import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { FindManyOptions } from 'typeorm';
import { businessToday } from '../../common/utils/business-date';
import { ExpenseCategory } from '../expenses/entities/expense-category.enum';
import { Expense } from '../expenses/entities/expense.entity';
import { MeasureUnit } from '../products/entities/measure-unit.enum';
import { Product } from '../products/entities/product.entity';
import { PaymentMethod } from '../sales/entities/payment-method.enum';
import { SaleItem } from '../sales/entities/sale-item.entity';
import { Sale } from '../sales/entities/sale.entity';
import { ReportsService } from './reports.service';

const COMPANY_ID = 'company-a';
const PERIOD = { from: '2026-11-01', to: '2026-11-30' };

/** QueryBuilder falso: registra as chamadas e devolve as linhas brutas informadas. */
class FakeQueryBuilder {
  readonly calls: { method: string; args: unknown[] }[] = [];

  constructor(private readonly rows: object[]) {}

  private record(method: string, args: unknown[]): this {
    this.calls.push({ method, args });
    return this;
  }

  select(...args: unknown[]) {
    return this.record('select', args);
  }
  addSelect(...args: unknown[]) {
    return this.record('addSelect', args);
  }
  innerJoin(...args: unknown[]) {
    return this.record('innerJoin', args);
  }
  where(...args: unknown[]) {
    return this.record('where', args);
  }
  andWhere(...args: unknown[]) {
    return this.record('andWhere', args);
  }
  groupBy(...args: unknown[]) {
    return this.record('groupBy', args);
  }
  addGroupBy(...args: unknown[]) {
    return this.record('addGroupBy', args);
  }
  orderBy(...args: unknown[]) {
    return this.record('orderBy', args);
  }
  addOrderBy(...args: unknown[]) {
    return this.record('addOrderBy', args);
  }
  getRawOne(): Promise<object | undefined> {
    return Promise.resolve(this.rows[0]);
  }
  getRawMany(): Promise<object[]> {
    return Promise.resolve(this.rows);
  }

  /** Condições e parâmetros passados em `where`/`andWhere`. */
  filters(): { conditions: unknown[]; params: Record<string, unknown> } {
    const filterCalls = this.calls.filter((c) => c.method === 'where' || c.method === 'andWhere');
    return {
      conditions: filterCalls.map((c) => c.args[0]),
      params: Object.assign({}, ...filterCalls.map((c) => c.args[1] as object)) as Record<
        string,
        unknown
      >,
    };
  }
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return Object.assign(new Product(), {
    id: 'product-1',
    companyId: COMPANY_ID,
    name: 'Cupcake',
    category: 'Cupcakes',
    measureUnit: MeasureUnit.Unit,
    description: '',
    cost: 4.5,
    price: 8,
    stock: 10,
    minStock: 5,
    active: true,
    ...overrides,
  });
}

describe('ReportsService', () => {
  let service: ReportsService;
  let builders: Record<'sale' | 'item' | 'expense', FakeQueryBuilder[]>;

  /** Linhas que cada próximo QueryBuilder vai devolver, por alias. */
  const nextRows: Record<'sale' | 'item' | 'expense', object[]> = {
    sale: [],
    item: [],
    expense: [],
  };

  function repositoryFor(alias: 'sale' | 'item' | 'expense') {
    return {
      createQueryBuilder: jest.fn((name: string) => {
        expect(name).toBe(alias);
        const builder = new FakeQueryBuilder(nextRows[alias]);
        builders[alias].push(builder);
        return builder;
      }),
    };
  }

  const productsRepository = {
    find: jest.fn<Promise<Product[]>, [FindManyOptions<Product>]>(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    builders = { sale: [], item: [], expense: [] };
    nextRows.sale = [];
    nextRows.item = [];
    nextRows.expense = [];
    const moduleRef = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: getRepositoryToken(Sale), useValue: repositoryFor('sale') },
        { provide: getRepositoryToken(SaleItem), useValue: repositoryFor('item') },
        { provide: getRepositoryToken(Expense), useValue: repositoryFor('expense') },
        { provide: getRepositoryToken(Product), useValue: productsRepository },
      ],
    }).compile();
    service = moduleRef.get(ReportsService);
  });

  /** Todas as consultas filtram pela empresa do token e pelo período. */
  /** Além da empresa e do período, as despesas param em hoje: as agendadas ficam fora. */
  function expectOnlyPostedExpenses(builder: FakeQueryBuilder): void {
    const { conditions, params } = builder.filters();
    expect(conditions).toEqual([
      'expense.companyId = :companyId',
      'expense.date BETWEEN :from AND :to',
      'expense.date <= :today',
    ]);
    expect(params).toEqual({ companyId: COMPANY_ID, ...PERIOD, today: businessToday() });
  }

  function expectCompanyAndPeriod(builder: FakeQueryBuilder, alias: string): void {
    const { conditions, params } = builder.filters();
    expect(conditions).toEqual([
      `${alias}.companyId = :companyId`,
      `${alias}.date BETWEEN :from AND :to`,
    ]);
    expect(params).toEqual({ companyId: COMPANY_ID, ...PERIOD });
  }

  describe('getSummary', () => {
    it('soma vendas, custos e despesas do período e calcula os lucros sem erro de arredondamento', async () => {
      // O PostgreSQL devolve numeric e COUNT como texto.
      nextRows.sale = [
        { salesCount: '3', grossSales: '31.40', discounts: '1.10', revenue: '30.30' },
      ];
      nextRows.item = [{ unitsSold: '7', weightSold: '1.350', costOfGoodsSold: '10.10' }];
      nextRows.expense = [{ expenses: '5.05' }];

      const summary = await service.getSummary(COMPANY_ID, PERIOD);

      expect(summary).toEqual({
        ...PERIOD,
        salesCount: 3,
        unitsSold: 7,
        weightSold: 1.35,
        grossSales: 31.4,
        discounts: 1.1,
        revenue: 30.3,
        costOfGoodsSold: 10.1,
        grossProfit: 20.2,
        expenses: 5.05,
        netProfit: 15.15,
        averageTicket: 10.1,
      });
      expectCompanyAndPeriod(builders.sale[0], 'sale');
      expectCompanyAndPeriod(builders.item[0], 'sale');
      expectOnlyPostedExpenses(builders.expense[0]);
      expect(builders.item[0].calls).toContainEqual({
        method: 'innerJoin',
        args: ['item.sale', 'sale'],
      });
    });

    it('devolve zeros (e ticket médio 0) quando não há movimento no período', async () => {
      nextRows.sale = [{ salesCount: '0', grossSales: '0', discounts: '0', revenue: '0' }];
      nextRows.item = [{ unitsSold: '0', costOfGoodsSold: '0' }];
      nextRows.expense = [{ expenses: '0' }];

      const summary = await service.getSummary(COMPANY_ID, PERIOD);

      expect(summary.salesCount).toBe(0);
      expect(summary.revenue).toBe(0);
      expect(summary.netProfit).toBe(0);
      expect(summary.averageTicket).toBe(0);
    });

    it('fica negativo quando as despesas passam do lucro bruto', async () => {
      nextRows.sale = [{ salesCount: '1', grossSales: '16', discounts: '0', revenue: '16' }];
      nextRows.item = [{ unitsSold: '2', costOfGoodsSold: '9' }];
      nextRows.expense = [{ expenses: '120' }];

      const summary = await service.getSummary(COMPANY_ID, PERIOD);

      expect(summary.grossProfit).toBe(7);
      expect(summary.netProfit).toBe(-113);
    });
  });

  describe('getProductSales', () => {
    it('agrupa por produto, converte os valores e calcula o lucro', async () => {
      nextRows.item = [
        {
          productId: 'product-1',
          productName: 'Bolo por kg',
          measureUnit: MeasureUnit.Kg,
          quantity: '12.500',
          revenue: '96.00',
          cost: '54.00',
        },
        {
          productId: 'product-2',
          productName: 'Brigadeiro',
          measureUnit: MeasureUnit.Unit,
          quantity: '5',
          revenue: '12.50',
          cost: '4.35',
        },
      ];

      const rows = await service.getProductSales(COMPANY_ID, PERIOD);

      expect(rows).toEqual([
        {
          productId: 'product-1',
          productName: 'Bolo por kg',
          measureUnit: MeasureUnit.Kg,
          quantity: 12.5,
          revenue: 96,
          cost: 54,
          profit: 42,
        },
        {
          productId: 'product-2',
          productName: 'Brigadeiro',
          measureUnit: MeasureUnit.Unit,
          quantity: 5,
          revenue: 12.5,
          cost: 4.35,
          profit: 8.15,
        },
      ]);
      const builder = builders.item[0];
      expectCompanyAndPeriod(builder, 'sale');
      expect(builder.calls).toContainEqual({ method: 'groupBy', args: ['item.productId'] });
      expect(builder.calls).toContainEqual({
        method: 'orderBy',
        args: ['SUM(item.quantity)', 'DESC'],
      });
    });
  });

  describe('getExpensesByCategory', () => {
    it('agrupa as despesas do período por categoria', async () => {
      nextRows.expense = [
        { category: ExpenseCategory.FixedBills, count: '3', total: '440.00' },
        { category: ExpenseCategory.Packaging, count: '1', total: '89.90' },
      ];

      const rows = await service.getExpensesByCategory(COMPANY_ID, PERIOD);

      expect(rows).toEqual([
        { category: ExpenseCategory.FixedBills, count: 3, total: 440 },
        { category: ExpenseCategory.Packaging, count: 1, total: 89.9 },
      ]);
      expectOnlyPostedExpenses(builders.expense[0]);
      expect(builders.expense[0].calls).toContainEqual({
        method: 'groupBy',
        args: ['expense.category'],
      });
    });
  });

  describe('getSalesByPaymentMethod', () => {
    it('agrupa as vendas do período por forma de pagamento', async () => {
      nextRows.sale = [
        { paymentMethod: PaymentMethod.Pix, salesCount: '4', total: '120.50' },
        { paymentMethod: PaymentMethod.Cash, salesCount: '1', total: '8.00' },
      ];

      const rows = await service.getSalesByPaymentMethod(COMPANY_ID, PERIOD);

      expect(rows).toEqual([
        { paymentMethod: PaymentMethod.Pix, salesCount: 4, total: 120.5 },
        { paymentMethod: PaymentMethod.Cash, salesCount: 1, total: 8 },
      ]);
      expectCompanyAndPeriod(builders.sale[0], 'sale');
      expect(builders.sale[0].calls).toContainEqual({
        method: 'groupBy',
        args: ['sale.paymentMethod'],
      });
    });
  });

  describe('getStock', () => {
    it('lista só os produtos ativos da empresa, com custo do estoque e alerta de mínimo', async () => {
      productsRepository.find.mockResolvedValue([
        makeProduct({ id: 'p1', name: 'Brigadeiro', cost: 0.35, stock: 3, minStock: 5 }),
        makeProduct({ id: 'p2', name: 'Cupcake', cost: 4.5, stock: 10, minStock: 10 }),
        makeProduct({ id: 'p3', name: 'Torta', cost: 30.1, stock: 2, minStock: 0 }),
        makeProduct({
          id: 'p4',
          name: 'Bolo por kg',
          measureUnit: MeasureUnit.Kg,
          cost: 17,
          stock: 1.35,
          minStock: 1,
        }),
      ]);

      const report = await service.getStock(COMPANY_ID);

      const options = productsRepository.find.mock.calls[0][0];
      expect(options.where).toEqual({ companyId: COMPANY_ID, active: true });
      expect(options.order).toEqual({ name: 'ASC' });
      expect(report.items.map((item) => [item.name, item.stockCost, item.belowMinimum])).toEqual([
        ['Brigadeiro', 1.05, true],
        ['Cupcake', 45, true],
        ['Torta', 60.2, false],
        ['Bolo por kg', 22.95, false],
      ]);
      expect(report.totals).toEqual({
        products: 4,
        units: 15,
        weight: 1.35,
        stockCost: 129.2,
        belowMinimum: 2,
      });
    });

    it('devolve lista vazia e totais zerados sem produtos ativos', async () => {
      productsRepository.find.mockResolvedValue([]);

      expect(await service.getStock(COMPANY_ID)).toEqual({
        items: [],
        totals: { products: 0, units: 0, weight: 0, stockCost: 0, belowMinimum: 0 },
      });
    });
  });
});
