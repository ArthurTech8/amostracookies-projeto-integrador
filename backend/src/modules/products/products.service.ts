import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, QueryFailedError, Repository } from 'typeorm';
import { Company } from '../companies/entities/company.entity';
import { SaleItem } from '../sales/entities/sale-item.entity';
import {
  buildInternalEan13,
  INTERNAL_EAN13_PREFIX,
  internalEan13Sequence,
  MAX_INTERNAL_SEQUENCE,
  parseBarcode,
  type ParsedBarcode,
} from './barcode';
import { CreateProductDto, MAX_STOCK } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { BarcodeType } from './entities/barcode-type.enum';
import { MeasureUnit } from './entities/measure-unit.enum';
import { Product } from './entities/product.entity';
import { requireValidQuantity } from './measure-unit';

const PRODUCT_NOT_FOUND = 'Produto não encontrado.';
const BARCODE_UNIQUE_INDEX = 'UQ_products_company_barcode';
const DUPLICATE_BARCODE = 'Já existe um produto com este código de barras.';

/** Valida e normaliza o código; o DTO já validou, então um erro aqui vira 400. */
function toParsedBarcode(raw: string): ParsedBarcode {
  const result = parseBarcode(raw);
  if (!result.ok) throw new BadRequestException(result.error);
  return result.barcode;
}

/** Violação do índice único de código de barras (dois cadastros simultâneos com o mesmo código). */
function isDuplicateBarcodeError(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError: unknown = error.driverError;
  return (
    typeof driverError === 'object' &&
    driverError !== null &&
    'code' in driverError &&
    driverError.code === '23505' &&
    'constraint' in driverError &&
    driverError.constraint === BARCODE_UNIQUE_INDEX
  );
}

/** Produtos da empresa do token. Toda consulta filtra por `companyId`. */
@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly productsRepository: Repository<Product>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  findAll(companyId: string): Promise<Product[]> {
    return this.productsRepository.find({ where: { companyId }, order: { name: 'ASC' } });
  }

  async findOne(companyId: string, id: string): Promise<Product> {
    // Produto de outra empresa é tratado como inexistente.
    const product = await this.productsRepository.findOne({ where: { id, companyId } });
    if (!product) throw new NotFoundException(PRODUCT_NOT_FOUND);
    return product;
  }

  /**
   * Busca pelo código de barras lido no caixa ou no cadastro. Devolve também produtos inativos,
   * para o cadastro poder reabri-los; quem vende confere `active` e `stock`.
   */
  async findByBarcode(companyId: string, code: string): Promise<Product> {
    const barcode = toParsedBarcode(code);
    const product = await this.productsRepository.findOne({
      where: { companyId, barcode: barcode.value },
    });
    if (!product) {
      throw new NotFoundException('Nenhum produto cadastrado com este código de barras.');
    }
    return product;
  }

  /** Cadastra o produto. Sem código de barras, gera um EAN-13 interno na mesma transação. */
  async create(companyId: string, dto: CreateProductDto): Promise<Product> {
    const measureUnit = dto.measureUnit ?? MeasureUnit.Unit;
    const stock = dto.stock ?? 0;
    const minStock = dto.minStock ?? 0;
    requireValidQuantity(stock, measureUnit, 'O estoque');
    requireValidQuantity(minStock, measureUnit, 'O estoque mínimo');
    try {
      return await this.dataSource.transaction(async (manager) => {
        const barcode =
          dto.barcode !== undefined
            ? await this.availableBarcode(manager, companyId, dto.barcode)
            : await this.nextInternalBarcode(manager, companyId);
        const product = manager.create(Product, {
          companyId,
          name: dto.name,
          category: dto.category,
          barcode: barcode.value,
          barcodeType: barcode.type,
          description: dto.description ?? '',
          measureUnit,
          cost: dto.cost,
          price: dto.price,
          stock,
          minStock,
          active: dto.active ?? true,
        });
        return manager.save(product);
      });
    } catch (error) {
      if (isDuplicateBarcodeError(error)) throw new ConflictException(DUPLICATE_BARCODE);
      throw error;
    }
  }

  async update(companyId: string, id: string, dto: UpdateProductDto): Promise<Product> {
    const product = await this.findOne(companyId, id);
    if (dto.barcode !== undefined) {
      const barcode = await this.availableBarcode(
        this.productsRepository.manager,
        companyId,
        dto.barcode,
        product.id,
      );
      product.barcode = barcode.value;
      product.barcodeType = barcode.type;
    }
    await this.changeMeasureUnit(product, dto.measureUnit);
    if (dto.name !== undefined) product.name = dto.name;
    if (dto.category !== undefined) product.category = dto.category;
    if (dto.description !== undefined) product.description = dto.description;
    if (dto.cost !== undefined) product.cost = dto.cost;
    if (dto.price !== undefined) product.price = dto.price;
    if (dto.stock !== undefined) product.stock = dto.stock;
    if (dto.minStock !== undefined) product.minStock = dto.minStock;
    if (dto.active !== undefined) product.active = dto.active;
    requireValidQuantity(product.stock, product.measureUnit, 'O estoque');
    requireValidQuantity(product.minStock, product.measureUnit, 'O estoque mínimo');
    try {
      return await this.productsRepository.save(product);
    } catch (error) {
      if (isDuplicateBarcodeError(error)) throw new ConflictException(DUPLICATE_BARCODE);
      throw error;
    }
  }

  /** "Excluir" desativa o produto: ele sai das vendas, mas o histórico é preservado. */
  async deactivate(companyId: string, id: string): Promise<Product> {
    const product = await this.findOne(companyId, id);
    product.active = false;
    return this.productsRepository.save(product);
  }

  /** Soma unidades ou kg ao estoque de forma atômica (sem risco de perder entradas simultâneas). */
  async addStock(companyId: string, id: string, quantity: number): Promise<Product> {
    const product = await this.findOne(companyId, id);
    requireValidQuantity(quantity, product.measureUnit, 'A quantidade');
    if (product.stock + quantity > MAX_STOCK) {
      throw new BadRequestException('O estoque ficaria maior que o permitido.');
    }
    await this.productsRepository.increment({ id, companyId }, 'stock', quantity);
    return this.findOne(companyId, id);
  }

  /**
   * Troca a unidade só enquanto não há vendas: depois disso, misturaria unidades com kg nos relatórios
   * e na devolução de estoque de uma venda excluída.
   */
  private async changeMeasureUnit(product: Product, measureUnit?: MeasureUnit): Promise<void> {
    if (!measureUnit || measureUnit === product.measureUnit) return;
    const sold = await this.productsRepository.manager.exists(SaleItem, {
      where: { productId: product.id, sale: { companyId: product.companyId } },
    });
    if (sold) {
      throw new ConflictException(
        'Este produto já tem vendas, então a forma de venda não pode mudar. Cadastre um novo produto.',
      );
    }
    product.measureUnit = measureUnit;
  }

  /**
   * Valida o código e confere se ele está livre na empresa. Quando já pertence a outro produto,
   * a mensagem diz qual é, para o operador encontrar o cadastro existente.
   */
  private async availableBarcode(
    manager: EntityManager,
    companyId: string,
    raw: string,
    currentProductId?: string,
  ): Promise<ParsedBarcode> {
    const barcode = toParsedBarcode(raw);
    const owner = await manager.findOne(Product, {
      where: { companyId, barcode: barcode.value },
    });
    if (owner && owner.id !== currentProductId) {
      throw new ConflictException(
        `O código de barras ${barcode.value} já pertence ao produto "${owner.name}".`,
      );
    }
    return barcode;
  }

  /**
   * Próximo EAN-13 interno da empresa (`20` + sequência + verificador).
   * Trava a linha da empresa até o fim da transação: dois cadastros simultâneos
   * não recebem o mesmo código. O índice único é a última proteção.
   */
  private async nextInternalBarcode(
    manager: EntityManager,
    companyId: string,
  ): Promise<ParsedBarcode> {
    await manager.findOne(Company, {
      where: { id: companyId },
      lock: { mode: 'pessimistic_write' },
    });
    const row = await manager
      .createQueryBuilder(Product, 'product')
      .select('MAX(product.barcode)', 'lastBarcode')
      .where('product.companyId = :companyId', { companyId })
      .andWhere('product.barcodeType = :type', { type: BarcodeType.Ean13 })
      .andWhere('product.barcode LIKE :prefix', { prefix: `${INTERNAL_EAN13_PREFIX}%` })
      .getRawOne<{ lastBarcode: string | null }>();

    const nextSequence = internalEan13Sequence(row?.lastBarcode ?? '') + 1;
    if (nextSequence > MAX_INTERNAL_SEQUENCE) {
      throw new ConflictException(
        'Os códigos internos da empresa acabaram. Cadastre o produto com um código de fábrica.',
      );
    }
    return { value: buildInternalEan13(nextSequence), type: BarcodeType.Ean13 };
  }
}
