import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, Between, type FindOperator, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { businessToday } from '../../common/utils/business-date';
import { MAX_MONEY } from '../products/dto/create-product.dto';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { type ExpenseResponseDto, toExpenseResponse } from './dto/expense-response.dto';
import type { ListExpensesQueryDto } from './dto/list-expenses-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { isItemCategory } from './entities/expense-category.enum';
import { ExpenseStatus } from './entities/expense-status.enum';
import { Expense } from './entities/expense.entity';
import { PackageUnit } from './entities/package-unit.enum';
import { ExpenseItemsService } from './expense-items.service';
import { isCompatibleUnit, packageTotal } from './package-math';

const PACKAGE_FIELDS = [
  'itemId',
  'packageCount',
  'packageSize',
  'packageUnit',
  'packagePrice',
] as const;

/** Despesas da empresa do token. Toda consulta filtra por `companyId`. */
@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense) private readonly expensesRepository: Repository<Expense>,
    private readonly itemsService: ExpenseItemsService,
  ) {}

  /**
   * Histórico de despesas, mais recentes primeiro. Com período, só as despesas entre `from` e `to`;
   * com `status`, só as lançadas ou só as agendadas.
   */
  async findAll(
    companyId: string,
    query: ListExpensesQueryDto = {},
  ): Promise<ExpenseResponseDto[]> {
    const { from, to, status } = query;
    const today = businessToday();
    const filters: FindOperator<string>[] = [];
    if (from && to) filters.push(Between(from, to));
    if (status === ExpenseStatus.Posted) filters.push(LessThanOrEqual(today));
    if (status === ExpenseStatus.Scheduled) filters.push(MoreThan(today));
    const expenses = await this.expensesRepository.find({
      where: {
        companyId,
        ...(filters.length && { date: filters.length > 1 ? And(...filters) : filters[0] }),
      },
      relations: { item: true },
      order: { date: 'DESC', createdAt: 'DESC' },
    });
    return expenses.map((expense) => toExpenseResponse(expense, today));
  }

  async findOne(companyId: string, id: string): Promise<ExpenseResponseDto> {
    return toExpenseResponse(await this.getExpense(companyId, id));
  }

  async create(
    companyId: string,
    userId: string,
    dto: CreateExpenseDto,
  ): Promise<ExpenseResponseDto> {
    const expense = this.expensesRepository.create({
      companyId,
      createdById: userId,
      category: dto.category,
      date: dto.date,
      recurring: dto.recurring ?? false,
    });
    await this.applyDetails(expense, dto, false);
    return toExpenseResponse(await this.expensesRepository.save(expense));
  }

  async update(companyId: string, id: string, dto: UpdateExpenseDto): Promise<ExpenseResponseDto> {
    const expense = await this.getExpense(companyId, id);
    // Compra registrada antes do cadastro de itens: pode ser salva sem escolher um.
    const canStayWithoutItem = isItemCategory(expense.category) && !expense.itemId;
    if (dto.category !== undefined) expense.category = dto.category;
    if (dto.date !== undefined) expense.date = dto.date;
    if (dto.recurring !== undefined) expense.recurring = dto.recurring;
    await this.applyDetails(expense, dto, canStayWithoutItem);
    return toExpenseResponse(await this.expensesRepository.save(expense));
  }

  /** "Lançar agora": a despesa agendada passa a ter a data de hoje e entra nos totais. */
  async postNow(companyId: string, id: string): Promise<ExpenseResponseDto> {
    const expense = await this.getExpense(companyId, id);
    const today = businessToday();
    if (expense.date <= today) throw new ConflictException('Esta despesa já foi lançada.');
    expense.date = today;
    return toExpenseResponse(await this.expensesRepository.save(expense), today);
  }

  async remove(companyId: string, id: string): Promise<void> {
    const expense = await this.getExpense(companyId, id);
    await this.expensesRepository.delete({ id: expense.id, companyId });
  }

  private async getExpense(companyId: string, id: string): Promise<Expense> {
    // Despesa de outra empresa é tratada como inexistente.
    const expense = await this.expensesRepository.findOne({
      where: { id, companyId },
      relations: { item: true },
    });
    if (!expense) throw new NotFoundException('Despesa não encontrada.');
    return expense;
  }

  /** Aplica descrição e valor, ou item e pacote, conforme a categoria que a despesa vai ter. */
  private async applyDetails(
    expense: Expense,
    dto: UpdateExpenseDto,
    canStayWithoutItem: boolean,
  ): Promise<void> {
    const sentPackage = PACKAGE_FIELDS.some((field) => dto[field] !== undefined);
    if (!isItemCategory(expense.category)) {
      if (sentPackage) {
        throw new BadRequestException('Item e pacote só valem para Ingredientes e Embalagens.');
      }
      this.applyDescription(expense, dto);
    } else if (canStayWithoutItem && !sentPackage) {
      this.applyDescription(expense, dto);
    } else {
      await this.applyPackage(expense, dto);
    }
  }

  private applyDescription(expense: Expense, dto: UpdateExpenseDto): void {
    const description = dto.description ?? expense.description;
    const amount = dto.amount ?? expense.amount;
    const missing: string[] = [];
    if (!description) missing.push('Informe a descrição da despesa.');
    if (!amount) missing.push('Informe o valor da despesa.');
    if (missing.length) throw new BadRequestException(missing);
    Object.assign(expense, {
      description,
      amount,
      item: null,
      itemId: null,
      packageCount: null,
      packageSize: null,
      packageUnit: null,
      packagePrice: null,
      supplier: null,
    });
  }

  private async applyPackage(expense: Expense, dto: UpdateExpenseDto): Promise<void> {
    const itemId = dto.itemId ?? expense.itemId;
    const packageCount = dto.packageCount ?? expense.packageCount;
    const packageSize = dto.packageSize ?? expense.packageSize;
    const packageUnit = dto.packageUnit ?? expense.packageUnit;
    const packagePrice = dto.packagePrice ?? expense.packagePrice;
    if (!itemId || !packageCount || !packageSize || !packageUnit || !packagePrice) {
      const missing: string[] = [];
      if (!itemId) missing.push('Selecione o item da compra.');
      if (!packageCount) missing.push('Informe a quantidade de pacotes.');
      if (!packageSize) missing.push('Informe o tamanho do pacote.');
      if (!packageUnit) missing.push('Informe a unidade do pacote.');
      if (!packagePrice) missing.push('Informe o valor por pacote.');
      throw new BadRequestException(missing);
    }

    const item = await this.itemsService.findById(expense.companyId, itemId);
    if (!item) throw new BadRequestException('Item não encontrado.');
    if (!isCompatibleUnit(packageUnit, item.baseUnit)) {
      throw new BadRequestException(
        `A unidade ${packageUnit} não serve para "${item.name}", que é medido em ${item.baseUnit}.`,
      );
    }
    if (packageUnit === PackageUnit.Unit && !Number.isInteger(packageSize)) {
      throw new BadRequestException('O tamanho do pacote em unidades deve ser um número inteiro.');
    }
    const amount = packageTotal(packageCount, packagePrice);
    if (amount > MAX_MONEY) throw new BadRequestException('O valor é maior que o permitido.');

    Object.assign(expense, {
      description: item.name,
      amount,
      item,
      itemId: item.id,
      packageCount,
      packageSize,
      packageUnit,
      packagePrice,
      supplier: (dto.supplier === undefined ? expense.supplier : dto.supplier) || null,
    });
  }
}
