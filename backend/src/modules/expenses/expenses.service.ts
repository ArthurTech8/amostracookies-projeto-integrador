import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import type { OptionalPeriodQueryDto } from '../../common/dto/period-query.dto';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { Expense } from './entities/expense.entity';

/** Despesas da empresa do token. Toda consulta filtra por `companyId`. */
@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense) private readonly expensesRepository: Repository<Expense>,
  ) {}

  /** Histórico de despesas, mais recentes primeiro. Com período, só as despesas entre `from` e `to`. */
  findAll(companyId: string, period: OptionalPeriodQueryDto = {}): Promise<Expense[]> {
    const { from, to } = period;
    return this.expensesRepository.find({
      where: from && to ? { companyId, date: Between(from, to) } : { companyId },
      order: { date: 'DESC', createdAt: 'DESC' },
    });
  }

  async findOne(companyId: string, id: string): Promise<Expense> {
    // Despesa de outra empresa é tratada como inexistente.
    const expense = await this.expensesRepository.findOne({ where: { id, companyId } });
    if (!expense) throw new NotFoundException('Despesa não encontrada.');
    return expense;
  }

  create(companyId: string, userId: string, dto: CreateExpenseDto): Promise<Expense> {
    const expense = this.expensesRepository.create({
      companyId,
      createdById: userId,
      description: dto.description,
      category: dto.category,
      amount: dto.amount,
      date: dto.date,
      recurring: dto.recurring ?? false,
    });
    return this.expensesRepository.save(expense);
  }

  async update(companyId: string, id: string, dto: UpdateExpenseDto): Promise<Expense> {
    const expense = await this.findOne(companyId, id);
    if (dto.description !== undefined) expense.description = dto.description;
    if (dto.category !== undefined) expense.category = dto.category;
    if (dto.amount !== undefined) expense.amount = dto.amount;
    if (dto.date !== undefined) expense.date = dto.date;
    if (dto.recurring !== undefined) expense.recurring = dto.recurring;
    return this.expensesRepository.save(expense);
  }

  async remove(companyId: string, id: string): Promise<void> {
    const expense = await this.findOne(companyId, id);
    await this.expensesRepository.delete({ id: expense.id, companyId });
  }
}
