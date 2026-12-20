import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Between } from 'typeorm';
import type { DeepPartial, FindManyOptions, FindOneOptions } from 'typeorm';
import type { CreateExpenseDto } from './dto/create-expense.dto';
import { ExpenseCategory } from './entities/expense-category.enum';
import { Expense } from './entities/expense.entity';
import { ExpensesService } from './expenses.service';

const COMPANY_ID = 'company-a';
const USER_ID = 'user-1';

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
    ...overrides,
  });
}

describe('ExpensesService', () => {
  let service: ExpensesService;

  const repository = {
    find: jest.fn<Promise<Expense[]>, [FindManyOptions<Expense>]>(),
    findOne: jest.fn<Promise<Expense | null>, [FindOneOptions<Expense>]>(),
    create: jest.fn((data: DeepPartial<Expense>) => Object.assign(new Expense(), data)),
    save: jest.fn((entity: Expense) => Promise.resolve(entity)),
    delete: jest.fn<Promise<unknown>, [object]>(),
  };

  const dto: CreateExpenseDto = {
    description: 'Compra de embalagens',
    category: ExpenseCategory.Packaging,
    amount: 89.9,
    date: '2026-11-30',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [ExpensesService, { provide: getRepositoryToken(Expense), useValue: repository }],
    }).compile();
    service = moduleRef.get(ExpensesService);
  });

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
        description: 'Compra de embalagens',
        category: ExpenseCategory.Packaging,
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
