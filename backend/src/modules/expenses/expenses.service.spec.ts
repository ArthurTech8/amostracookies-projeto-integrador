import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { And, Between, LessThanOrEqual, MoreThan } from 'typeorm';
import type { DeepPartial, FindManyOptions, FindOneOptions } from 'typeorm';
import type { CreateExpenseDto } from './dto/create-expense.dto';
import { BaseUnit } from './entities/base-unit.enum';
import { ExpenseCategory } from './entities/expense-category.enum';
import { ExpenseItem } from './entities/expense-item.entity';
import { ExpenseStatus } from './entities/expense-status.enum';
import { Expense } from './entities/expense.entity';
import { PackageUnit } from './entities/package-unit.enum';
import { ExpenseItemsService } from './expense-items.service';
import { ExpensesService } from './expenses.service';

const COMPANY_ID = 'company-a';
const USER_ID = 'user-1';
/** 23h30 do dia 30 em São Paulo; em UTC já é dia 1º. */
const NOW = new Date('2026-12-01T02:30:00Z');
const TODAY = '2026-11-30';
const TOMORROW = '2026-12-01';

const SUGAR = Object.assign(new ExpenseItem(), {
  id: 'item-sugar',
  companyId: COMPANY_ID,
  name: 'Açúcar refinado',
  nameKey: 'acucarrefinado',
  baseUnit: BaseUnit.Gram,
});

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return Object.assign(new Expense(), {
    id: 'expense-1',
    companyId: COMPANY_ID,
    createdById: USER_ID,
    description: 'Internet',
    category: ExpenseCategory.FixedBills,
    amount: 120,
    date: '2026-11-30',
    recurring: true,
    itemId: null,
    item: null,
    packageCount: null,
    packageSize: null,
    packageUnit: null,
    packagePrice: null,
    supplier: null,
    ...overrides,
  });
}

const SUGAR_PURCHASE = {
  category: ExpenseCategory.Ingredients,
  description: SUGAR.name,
  amount: 88,
  itemId: SUGAR.id,
  item: SUGAR,
  packageCount: 4,
  packageSize: 5,
  packageUnit: PackageUnit.Kilogram,
  packagePrice: 22,
  supplier: 'União',
};

describe('ExpensesService', () => {
  let service: ExpensesService;

  const repository = {
    find: jest.fn<Promise<Expense[]>, [FindManyOptions<Expense>]>(),
    findOne: jest.fn<Promise<Expense | null>, [FindOneOptions<Expense>]>(),
    create: jest.fn((data: DeepPartial<Expense>) => Object.assign(new Expense(), data)),
    save: jest.fn((entity: Expense) => Promise.resolve(entity)),
    delete: jest.fn<Promise<unknown>, [object]>(),
  };
  const items = {
    findById: jest.fn((companyId: string, id: string) =>
      Promise.resolve(companyId === COMPANY_ID && id === SUGAR.id ? SUGAR : null),
    ),
  };

  const dto: CreateExpenseDto = {
    description: 'Conserto do forno',
    category: ExpenseCategory.Maintenance,
    amount: 89.9,
    date: '2026-11-30',
  };
  const purchase: CreateExpenseDto = {
    category: ExpenseCategory.Ingredients,
    date: '2026-11-30',
    itemId: SUGAR.id,
    packageCount: 4,
    packageSize: 5,
    packageUnit: PackageUnit.Kilogram,
    packagePrice: 22,
  };

  /** Mensagens do erro 400, como a API as devolve. */
  async function messagesOf(promise: Promise<unknown>): Promise<unknown> {
    const error: unknown = await promise.then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(BadRequestException);
    return ((error as BadRequestException).getResponse() as { message: unknown }).message;
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    const moduleRef = await Test.createTestingModule({
      providers: [
        ExpensesService,
        { provide: getRepositoryToken(Expense), useValue: repository },
        { provide: ExpenseItemsService, useValue: items },
      ],
    }).compile();
    service = moduleRef.get(ExpensesService);
  });

  afterEach(() => jest.useRealTimers());

  describe('findAll / findOne', () => {
    it('lista só as despesas da empresa do token, mais recentes primeiro', async () => {
      repository.find.mockResolvedValue([makeExpense()]);

      await service.findAll(COMPANY_ID);

      const options = repository.find.mock.calls[0][0];
      expect(options.where).toEqual({ companyId: COMPANY_ID });
      expect(options.order).toEqual({ date: 'DESC', createdAt: 'DESC' });
    });

    it('com período, lista só as despesas da empresa entre as duas datas', async () => {
      repository.find.mockResolvedValue([]);

      await service.findAll(COMPANY_ID, { from: '2026-11-01', to: '2026-11-30' });

      expect(repository.find.mock.calls[0][0].where).toEqual({
        companyId: COMPANY_ID,
        date: Between('2026-11-01', '2026-11-30'),
      });
    });

    it('filtra por situação, com ou sem período, pelo dia de São Paulo', async () => {
      repository.find.mockResolvedValue([]);
      const period = { from: '2026-11-01', to: '2026-12-31' };

      await service.findAll(COMPANY_ID, { status: ExpenseStatus.Scheduled });
      await service.findAll(COMPANY_ID, { ...period, status: ExpenseStatus.Posted });

      expect(repository.find.mock.calls[0][0].where).toEqual({
        companyId: COMPANY_ID,
        date: MoreThan(TODAY),
      });
      expect(repository.find.mock.calls[1][0].where).toEqual({
        companyId: COMPANY_ID,
        date: And(Between(period.from, period.to), LessThanOrEqual(TODAY)),
      });
    });

    it('calcula a situação pela data em São Paulo', async () => {
      repository.find.mockResolvedValue([
        makeExpense({ date: TOMORROW }),
        makeExpense({ date: TODAY }),
      ]);

      const expenses = await service.findAll(COMPANY_ID);

      expect(expenses.map((expense) => expense.status)).toEqual(['scheduled', 'posted']);
    });

    it('devolve 404 para despesa de outra empresa', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findOne(COMPANY_ID, 'despesa-de-outra-empresa')).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.findOne.mock.calls[0][0].where).toEqual({
        id: 'despesa-de-outra-empresa',
        companyId: COMPANY_ID,
      });
    });
  });

  describe('create', () => {
    it('grava a despesa com a empresa e o usuário do token', async () => {
      const expense = await service.create(COMPANY_ID, USER_ID, { ...dto, recurring: true });

      expect(expense).toMatchObject({
        companyId: COMPANY_ID,
        createdById: USER_ID,
        description: 'Conserto do forno',
        category: ExpenseCategory.Maintenance,
        amount: 89.9,
        date: '2026-11-30',
        recurring: true,
      });
      expect(repository.save).toHaveBeenCalledTimes(1);
    });

    it('usa recurring false quando não for informado', async () => {
      const expense = await service.create(COMPANY_ID, USER_ID, dto);

      expect(expense.recurring).toBe(false);
    });

    it('na compra de um item, calcula o total, a quantidade e o custo por kg', async () => {
      const expense = await service.create(COMPANY_ID, USER_ID, {
        ...purchase,
        // Enviados por engano: o backend recalcula e usa o nome do item.
        amount: 1,
        description: 'outra coisa',
        supplier: '',
      });

      expect(expense).toMatchObject({
        description: 'Açúcar refinado',
        amount: 88,
        item: { id: SUGAR.id, name: SUGAR.name, baseUnit: 'g' },
        totalQuantity: 20,
        quantityUnit: 'kg',
        unitCost: 4.4,
        supplier: null,
      });
    });

    it('ingrediente sem item é recusado, com o que falta preencher', async () => {
      const messages = await messagesOf(
        service.create(COMPANY_ID, USER_ID, { ...dto, category: ExpenseCategory.Packaging }),
      );

      expect(messages).toEqual([
        'Selecione o item da compra.',
        'Informe a quantidade de pacotes.',
        'Informe o tamanho do pacote.',
        'Informe a unidade do pacote.',
        'Informe o valor por pacote.',
      ]);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('as outras categorias exigem descrição e valor e recusam pacote', async () => {
      const semDados = { category: ExpenseCategory.Other, date: TODAY };

      expect(await messagesOf(service.create(COMPANY_ID, USER_ID, semDados))).toEqual([
        'Informe a descrição da despesa.',
        'Informe o valor da despesa.',
      ]);
      expect(
        await messagesOf(service.create(COMPANY_ID, USER_ID, { ...dto, itemId: SUGAR.id })),
      ).toBe('Item e pacote só valem para Ingredientes e Embalagens.');
    });

    it('recusa unidade incompatível e item de outra empresa', async () => {
      expect(
        await messagesOf(
          service.create(COMPANY_ID, USER_ID, { ...purchase, packageUnit: PackageUnit.Liter }),
        ),
      ).toBe('A unidade l não serve para "Açúcar refinado", que é medido em g.');
      expect(
        await messagesOf(service.create(COMPANY_ID, USER_ID, { ...purchase, itemId: 'item-x' })),
      ).toBe('Item não encontrado.');
    });
  });

  describe('update', () => {
    it('altera só os campos enviados', async () => {
      repository.findOne.mockResolvedValue(makeExpense());

      const expense = await service.update(COMPANY_ID, 'expense-1', { amount: 150 });

      expect(expense).toMatchObject({ amount: 150, description: 'Internet', recurring: true });
      expect(repository.findOne.mock.calls[0][0].where).toEqual({
        id: 'expense-1',
        companyId: COMPANY_ID,
      });
    });

    it('despesa de outra empresa devolve 404 sem salvar', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.update(COMPANY_ID, 'expense-x', { amount: 150 })).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('update de compras', () => {
    it('recalcula o total quando muda só a quantidade', async () => {
      repository.findOne.mockResolvedValue(makeExpense(SUGAR_PURCHASE));

      const expense = await service.update(COMPANY_ID, 'expense-1', { packageCount: 5 });

      expect(expense).toMatchObject({ amount: 110, totalQuantity: 25, supplier: 'União' });
    });

    it('lançamento antigo de ingrediente é salvo sem item, e pode ganhar um', async () => {
      const antigo = { category: ExpenseCategory.Ingredients, description: 'Farinha' };
      repository.findOne.mockResolvedValue(makeExpense(antigo));
      expect(await service.update(COMPANY_ID, 'expense-1', { amount: 50 })).toMatchObject({
        description: 'Farinha',
        amount: 50,
        item: null,
        unitCost: null,
      });

      repository.findOne.mockResolvedValue(makeExpense(antigo));
      expect(await service.update(COMPANY_ID, 'expense-1', purchase)).toMatchObject({
        description: 'Açúcar refinado',
        amount: 88,
      });
    });

    it('trocar para uma categoria com item exige o item; trocar para outra limpa o pacote', async () => {
      repository.findOne.mockResolvedValue(makeExpense());
      await messagesOf(
        service.update(COMPANY_ID, 'expense-1', { category: ExpenseCategory.Packaging }),
      );

      repository.findOne.mockResolvedValue(makeExpense(SUGAR_PURCHASE));
      const expense = await service.update(COMPANY_ID, 'expense-1', {
        category: ExpenseCategory.Other,
        description: 'Doação',
        amount: 10,
      });
      expect(expense).toMatchObject({
        description: 'Doação',
        amount: 10,
        item: null,
        packageCount: null,
        supplier: null,
      });
    });
  });

  describe('postNow', () => {
    it('muda a data da agendada para hoje em São Paulo', async () => {
      repository.findOne.mockResolvedValue(makeExpense({ date: '2027-01-15' }));

      const expense = await service.postNow(COMPANY_ID, 'expense-1');

      expect(expense).toMatchObject({ date: TODAY, status: 'posted' });
    });

    it('despesa já lançada devolve 409 sem salvar', async () => {
      repository.findOne.mockResolvedValue(makeExpense({ date: TODAY }));

      await expect(service.postNow(COMPANY_ID, 'expense-1')).rejects.toThrow(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('exclui a despesa filtrando pela empresa', async () => {
      repository.findOne.mockResolvedValue(makeExpense());

      await service.remove(COMPANY_ID, 'expense-1');

      expect(repository.delete).toHaveBeenCalledWith({ id: 'expense-1', companyId: COMPANY_ID });
    });

    it('despesa de outra empresa devolve 404 sem excluir', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.remove(COMPANY_ID, 'expense-x')).rejects.toThrow(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
