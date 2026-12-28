import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/utils/unique-violation';
import type { CreateExpenseItemDto } from './dto/create-expense-item.dto';
import { EXPENSE_ITEM_UNIQUE_INDEX, ExpenseItem } from './entities/expense-item.entity';

/** Chave do nome: "Açúcar  Refinado" e "acucar refinado" são o mesmo item. */
export function expenseItemKey(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '');
}

/** Ingredientes e embalagens da empresa do token. Toda consulta filtra por `companyId`. */
@Injectable()
export class ExpenseItemsService {
  constructor(
    @InjectRepository(ExpenseItem) private readonly itemsRepository: Repository<ExpenseItem>,
  ) {}

  findAll(companyId: string): Promise<ExpenseItem[]> {
    return this.itemsRepository.find({ where: { companyId }, order: { nameKey: 'ASC' } });
  }

  /** Item da empresa ou `null`; o de outra empresa é tratado como inexistente. */
  findById(companyId: string, id: string): Promise<ExpenseItem | null> {
    return this.itemsRepository.findOne({ where: { id, companyId } });
  }

  async create(companyId: string, dto: CreateExpenseItemDto): Promise<ExpenseItem> {
    const nameKey = expenseItemKey(dto.name);
    const existing = await this.itemsRepository.findOne({ where: { companyId, nameKey } });
    if (existing) throw new ConflictException(`O item "${existing.name}" já está cadastrado.`);
    try {
      return await this.itemsRepository.save(
        this.itemsRepository.create({
          companyId,
          name: dto.name,
          nameKey,
          baseUnit: dto.baseUnit,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error, EXPENSE_ITEM_UNIQUE_INDEX)) {
        throw new ConflictException(`O item "${dto.name}" já está cadastrado.`);
      }
      throw error;
    }
  }
}
