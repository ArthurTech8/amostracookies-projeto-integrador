import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { PeriodQueryDto } from '../../common/dto/period-query.dto';
import { lineTotalCents, roundQuantity } from '../../common/utils/quantity';
import { ExpenseCategory } from '../expenses/entities/expense-category.enum';
import { Expense } from '../expenses/entities/expense.entity';
import { MeasureUnit } from '../products/entities/measure-unit.enum';
import { Product } from '../products/entities/product.entity';
import { PaymentMethod } from '../sales/entities/payment-method.enum';
import { SaleItem } from '../sales/entities/sale-item.entity';
import { SaleStatus } from '../sales/entities/sale-status.enum';
import { Sale } from '../sales/entities/sale.entity';
import type {
  ExpenseCategoryReportItemDto,
  PaymentMethodReportItemDto,
  ProductSalesReportItemDto,
  ReportSummaryDto,
  StockReportDto,
  StockReportItemDto,
} from './dto/report-responses.dto';

/** Valor numérico vindo de uma consulta bruta: o PostgreSQL devolve `numeric` e `bigint` como texto. */
type RawNumber = string | number | null | undefined;

interface SalesTotalsRow {
  salesCount: RawNumber;
  grossSales: RawNumber;
  discounts: RawNumber;
  revenue: RawNumber;
}

interface ItemsTotalsRow {
  unitsSold: RawNumber;
  weightSold: RawNumber;
  costOfGoodsSold: RawNumber;
}

interface ExpensesTotalsRow {
  expenses: RawNumber;
}

interface ProductSalesRow {
  productId: string;
  productName: string;
  measureUnit: MeasureUnit;
  quantity: RawNumber;
  revenue: RawNumber;
  cost: RawNumber;
}

interface ExpenseCategoryRow {
  category: ExpenseCategory;
  count: RawNumber;
  total: RawNumber;
}

interface PaymentMethodRow {
  paymentMethod: PaymentMethod;
  salesCount: RawNumber;
  total: RawNumber;
}

/** Converte reais em centavos inteiros, para somar e subtrair sem erro de arredondamento. */
function toCents(value: RawNumber): number {
  return Math.round(Number(value ?? 0) * 100);
}

function toQuantity(value: RawNumber): number {
  return roundQuantity(Number(value ?? 0));
}

function toInteger(value: RawNumber): number {
  return Math.round(Number(value ?? 0));
}

/**
 * Relatórios da empresa do token. Somente leitura: as somas são feitas no banco,
 * sempre filtradas por `companyId` e, quando há período, pela data da venda ou da despesa.
 * De vendas, só as concluídas entram.
 */
@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Sale) private readonly salesRepository: Repository<Sale>,
    @InjectRepository(SaleItem) private readonly saleItemsRepository: Repository<SaleItem>,
    @InjectRepository(Expense) private readonly expensesRepository: Repository<Expense>,
    @InjectRepository(Product) private readonly productsRepository: Repository<Product>,
  ) {}

  /** Faturamento, custos, despesas e lucro do período. */
  async getSummary(companyId: string, period: PeriodQueryDto): Promise<ReportSummaryDto> {
    const { from, to } = period;
    const [sales, items, expenses] = await Promise.all([
      this.salesRepository
        .createQueryBuilder('sale')
        .select('COUNT(sale.id)', 'salesCount')
        .addSelect('COALESCE(SUM(sale.subtotal), 0)', 'grossSales')
        .addSelect('COALESCE(SUM(sale.discount), 0)', 'discounts')
        .addSelect('COALESCE(SUM(sale.total), 0)', 'revenue')
        .where('sale.companyId = :companyId', { companyId })
        .andWhere('sale.date BETWEEN :from AND :to', { from, to })
        .andWhere('sale.status = :status', { status: SaleStatus.Completed })
        .getRawOne<SalesTotalsRow>(),
      this.saleItemsRepository
        .createQueryBuilder('item')
        .innerJoin('item.sale', 'sale')
        .select(
          "COALESCE(SUM(item.quantity) FILTER (WHERE item.measureUnit = 'unit'), 0)",
          'unitsSold',
        )
        .addSelect(
          "COALESCE(SUM(item.quantity) FILTER (WHERE item.measureUnit = 'kg'), 0)",
          'weightSold',
        )
        .addSelect('COALESCE(SUM(ROUND(item.quantity * item.unitCost, 2)), 0)', 'costOfGoodsSold')
        .where('sale.companyId = :companyId', { companyId })
        .andWhere('sale.date BETWEEN :from AND :to', { from, to })
        .andWhere('sale.status = :status', { status: SaleStatus.Completed })
        .getRawOne<ItemsTotalsRow>(),
      this.expensesRepository
        .createQueryBuilder('expense')
        .select('COALESCE(SUM(expense.amount), 0)', 'expenses')
        .where('expense.companyId = :companyId', { companyId })
        .andWhere('expense.date BETWEEN :from AND :to', { from, to })
        .getRawOne<ExpensesTotalsRow>(),
    ]);

    const salesCount = toInteger(sales?.salesCount);
    const revenueCents = toCents(sales?.revenue);
    const costCents = toCents(items?.costOfGoodsSold);
    const expensesCents = toCents(expenses?.expenses);
    const grossProfitCents = revenueCents - costCents;

    return {
      from,
      to,
      salesCount,
      unitsSold: toInteger(items?.unitsSold),
      weightSold: toQuantity(items?.weightSold),
      grossSales: toCents(sales?.grossSales) / 100,
      discounts: toCents(sales?.discounts) / 100,
      revenue: revenueCents / 100,
      costOfGoodsSold: costCents / 100,
      grossProfit: grossProfitCents / 100,
      expenses: expensesCents / 100,
      netProfit: (grossProfitCents - expensesCents) / 100,
      averageTicket: salesCount > 0 ? Math.round(revenueCents / salesCount) / 100 : 0,
    };
  }

  /** Vendas por produto no período, dos mais vendidos para os menos vendidos. */
  async getProductSales(
    companyId: string,
    period: PeriodQueryDto,
  ): Promise<ProductSalesReportItemDto[]> {
    const rows = await this.saleItemsRepository
      .createQueryBuilder('item')
      .innerJoin('item.sale', 'sale')
      .innerJoin('item.product', 'product')
      .select('item.productId', 'productId')
      .addSelect('product.name', 'productName')
      .addSelect('item.measureUnit', 'measureUnit')
      .addSelect('SUM(item.quantity)', 'quantity')
      .addSelect('SUM(ROUND(item.quantity * item.unitPrice, 2))', 'revenue')
      .addSelect('SUM(ROUND(item.quantity * item.unitCost, 2))', 'cost')
      .where('sale.companyId = :companyId', { companyId })
      .andWhere('sale.date BETWEEN :from AND :to', { from: period.from, to: period.to })
      .andWhere('sale.status = :status', { status: SaleStatus.Completed })
      .groupBy('item.productId')
      .addGroupBy('product.name')
      .addGroupBy('item.measureUnit')
      .orderBy('SUM(item.quantity)', 'DESC')
      .addOrderBy('product.name', 'ASC')
      .getRawMany<ProductSalesRow>();

    return rows.map((row) => {
      const revenueCents = toCents(row.revenue);
      const costCents = toCents(row.cost);
      return {
        productId: row.productId,
        productName: row.productName,
        measureUnit: row.measureUnit,
        quantity: toQuantity(row.quantity),
        revenue: revenueCents / 100,
        cost: costCents / 100,
        profit: (revenueCents - costCents) / 100,
      };
    });
  }

  /** Despesas por categoria no período, da maior para a menor. */
  async getExpensesByCategory(
    companyId: string,
    period: PeriodQueryDto,
  ): Promise<ExpenseCategoryReportItemDto[]> {
    const rows = await this.expensesRepository
      .createQueryBuilder('expense')
      .select('expense.category', 'category')
      .addSelect('COUNT(expense.id)', 'count')
      .addSelect('SUM(expense.amount)', 'total')
      .where('expense.companyId = :companyId', { companyId })
      .andWhere('expense.date BETWEEN :from AND :to', { from: period.from, to: period.to })
      .groupBy('expense.category')
      .orderBy('SUM(expense.amount)', 'DESC')
      .getRawMany<ExpenseCategoryRow>();

    return rows.map((row) => ({
      category: row.category,
      count: toInteger(row.count),
      total: toCents(row.total) / 100,
    }));
  }

  /** Vendas por forma de pagamento no período, da maior para a menor. */
  async getSalesByPaymentMethod(
    companyId: string,
    period: PeriodQueryDto,
  ): Promise<PaymentMethodReportItemDto[]> {
    const rows = await this.salesRepository
      .createQueryBuilder('sale')
      .select('sale.paymentMethod', 'paymentMethod')
      .addSelect('COUNT(sale.id)', 'salesCount')
      .addSelect('SUM(sale.total)', 'total')
      .where('sale.companyId = :companyId', { companyId })
      .andWhere('sale.date BETWEEN :from AND :to', { from: period.from, to: period.to })
      .andWhere('sale.status = :status', { status: SaleStatus.Completed })
      .groupBy('sale.paymentMethod')
      .orderBy('SUM(sale.total)', 'DESC')
      .getRawMany<PaymentMethodRow>();

    return rows.map((row) => ({
      paymentMethod: row.paymentMethod,
      salesCount: toInteger(row.salesCount),
      total: toCents(row.total) / 100,
    }));
  }

  /** Estoque atual dos produtos ativos. Produtos desativados ficam de fora. */
  async getStock(companyId: string): Promise<StockReportDto> {
    const products = await this.productsRepository.find({
      where: { companyId, active: true },
      order: { name: 'ASC' },
    });

    let totalUnits = 0;
    let totalWeight = 0;
    let totalCostCents = 0;
    let belowMinimum = 0;
    const items = products.map((product): StockReportItemDto => {
      const stockCostCents = lineTotalCents(product.cost, product.stock);
      const isBelowMinimum = product.stock <= product.minStock;
      if (product.measureUnit === MeasureUnit.Kg) totalWeight += product.stock;
      else totalUnits += product.stock;
      totalCostCents += stockCostCents;
      if (isBelowMinimum) belowMinimum += 1;
      return {
        productId: product.id,
        name: product.name,
        category: product.category,
        measureUnit: product.measureUnit,
        stock: product.stock,
        minStock: product.minStock,
        cost: product.cost,
        price: product.price,
        stockCost: stockCostCents / 100,
        belowMinimum: isBelowMinimum,
      };
    });

    return {
      items,
      totals: {
        products: products.length,
        units: totalUnits,
        weight: roundQuantity(totalWeight),
        stockCost: totalCostCents / 100,
        belowMinimum,
      },
    };
  }
}
