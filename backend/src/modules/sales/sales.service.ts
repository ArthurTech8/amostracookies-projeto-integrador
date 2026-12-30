import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, type EntityManager, In, Repository } from 'typeorm';
import type { OptionalPeriodQueryDto } from '../../common/dto/period-query.dto';
import { lineTotalCents } from '../../common/utils/quantity';
import { Payment } from '../payments/entities/payment.entity';
import { MAX_MONEY } from '../products/dto/create-product.dto';
import { Product } from '../products/entities/product.entity';
import { requireValidQuantity } from '../products/measure-unit';
import { CreateSaleDto } from './dto/create-sale.dto';
import { SaleItem } from './entities/sale-item.entity';
import { SaleStatus } from './entities/sale-status.enum';
import { Sale } from './entities/sale.entity';

const SALE_NOT_FOUND = 'Venda não encontrada.';

/** Converte reais em centavos inteiros, para somar sem erro de arredondamento. */
function toCents(value: number): number {
  return Math.round(value * 100);
}

export interface CreateSaleOptions {
  /** Padrão: concluída. */
  status?: SaleStatus.Completed | SaleStatus.PendingPayment;
  /** Roda na mesma transação, com a venda já gravada. Uma falha aqui desfaz a venda. */
  onSaved?: (manager: EntityManager, sale: Sale) => Promise<void>;
}

/** Vendas da empresa do token. Toda consulta filtra por `companyId`. */
@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale) private readonly salesRepository: Repository<Sale>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /**
   * Vendas concluídas, mais recentes primeiro. Com período, só as vendas entre `from` e `to`.
   * Pendentes e canceladas ficam de fora: a Visão geral soma esta lista.
   */
  findAll(companyId: string, period: OptionalPeriodQueryDto = {}): Promise<Sale[]> {
    const { from, to } = period;
    const completed = { companyId, status: SaleStatus.Completed };
    return this.salesRepository.find({
      where: from && to ? { ...completed, date: Between(from, to) } : completed,
      relations: { items: true },
      order: { date: 'DESC', createdAt: 'DESC' },
    });
  }

  /** Uma venda, em qualquer status. */
  async findOne(companyId: string, id: string): Promise<Sale> {
    // Venda de outra empresa é tratada como inexistente.
    const sale = await this.salesRepository.findOne({
      where: { id, companyId },
      relations: { items: true },
    });
    if (!sale) throw new NotFoundException(SALE_NOT_FOUND);
    return sale;
  }

  /** Registra a venda e baixa o estoque dos produtos na mesma transação. */
  create(
    companyId: string,
    userId: string,
    dto: CreateSaleDto,
    options: CreateSaleOptions = {},
  ): Promise<Sale> {
    return this.dataSource.transaction(async (manager) => {
      const productIds = dto.items.map((item) => item.productId);

      // Trava as linhas dos produtos até o fim da transação: duas vendas simultâneas
      // não conseguem vender o mesmo estoque. A ordem por id evita deadlock.
      const products = await manager.find(Product, {
        where: { id: In(productIds), companyId, active: true },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const productsById = new Map(products.map((product) => [product.id, product]));

      let subtotalCents = 0;
      const items = dto.items.map((item) => {
        const product = productsById.get(item.productId);
        if (!product) throw new NotFoundException('Produto não encontrado ou inativo.');
        requireValidQuantity(item.quantity, product.measureUnit, `A quantidade de ${product.name}`);
        if (product.stock < item.quantity) {
          throw new BadRequestException(`Estoque insuficiente para ${product.name}.`);
        }
        subtotalCents += lineTotalCents(product.price, item.quantity);
        return manager.create(SaleItem, {
          productId: product.id,
          productName: product.name,
          measureUnit: product.measureUnit,
          quantity: item.quantity,
          unitPrice: product.price,
          unitCost: product.cost,
        });
      });

      const discountCents = toCents(dto.discount ?? 0);
      if (subtotalCents > toCents(MAX_MONEY)) {
        throw new BadRequestException('O valor da venda é maior que o permitido.');
      }
      if (discountCents > subtotalCents) {
        throw new BadRequestException('O desconto não pode ser maior que o subtotal.');
      }

      for (const item of dto.items) {
        await manager.decrement(Product, { id: item.productId, companyId }, 'stock', item.quantity);
      }

      const sale = await manager.save(
        manager.create(Sale, {
          companyId,
          createdById: userId,
          status: options.status ?? SaleStatus.Completed,
          date: dto.date,
          paymentMethod: dto.paymentMethod,
          subtotal: subtotalCents / 100,
          discount: discountCents / 100,
          total: (subtotalCents - discountCents) / 100,
          items,
        }),
      );
      await options.onSaved?.(manager, sale);
      return sale;
    });
  }

  /** Exclui uma venda concluída e devolve ao estoque as quantidades vendidas, na mesma transação. */
  async remove(companyId: string, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      // Trava a venda: duas exclusões simultâneas não devolvem o estoque duas vezes.
      const sale = await manager.findOne(Sale, {
        where: { id, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sale) throw new NotFoundException(SALE_NOT_FOUND);
      // A cancelada já devolveu o estoque, e a pendente ainda pode ser paga.
      if (sale.status !== SaleStatus.Completed) {
        throw new ConflictException('Só é possível excluir uma venda concluída.');
      }
      if (await manager.existsBy(Payment, { saleId: sale.id })) {
        throw new ConflictException(
          'Esta venda foi paga pelo Mercado Pago e não pode ser excluída por aqui.',
        );
      }

      await this.returnStock(manager, sale);
      // Os itens saem junto (ON DELETE CASCADE).
      await manager.delete(Sale, { id, companyId });
    });
  }

  /**
   * Conclui ou cancela uma venda pendente, na transação de quem chama. Cancelar devolve o estoque.
   * Devolve `false`, sem mudar nada, se a venda já não estiver pendente.
   */
  async settlePending(
    manager: EntityManager,
    companyId: string,
    id: string,
    status: SaleStatus.Completed | SaleStatus.Cancelled,
  ): Promise<boolean> {
    // A trava impede que duas confirmações, ou uma confirmação e um cancelamento, valham juntas.
    const sale = await manager.findOne(Sale, {
      where: { id, companyId },
      lock: { mode: 'pessimistic_write' },
    });
    if (sale?.status !== SaleStatus.PendingPayment) return false;

    if (status === SaleStatus.Cancelled) await this.returnStock(manager, sale);
    await manager.update(Sale, { id, companyId }, { status });
    return true;
  }

  private async returnStock(manager: EntityManager, sale: Sale): Promise<void> {
    const items = await manager.find(SaleItem, { where: { saleId: sale.id } });
    for (const item of items) {
      await manager.increment(
        Product,
        { id: item.productId, companyId: sale.companyId },
        'stock',
        item.quantity,
      );
    }
  }
}
