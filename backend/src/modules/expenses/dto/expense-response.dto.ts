import { businessToday } from '../../../common/utils/business-date';
import { BaseUnit } from '../entities/base-unit.enum';
import { ExpenseCategory } from '../entities/expense-category.enum';
import type { ExpenseItem } from '../entities/expense-item.entity';
import { ExpenseStatus } from '../entities/expense-status.enum';
import type { Expense } from '../entities/expense.entity';
import { PackageUnit } from '../entities/package-unit.enum';
import { summarizePackages } from '../package-math';

/** Ingrediente ou embalagem cadastrado. */
export class ExpenseItemResponseDto {
  id!: string;
  name!: string;
  baseUnit!: BaseUnit;
}

/** Despesa como a API devolve: os dados gravados mais a situação e os cálculos do pacote. */
export class ExpenseResponseDto {
  id!: string;
  companyId!: string;
  createdById!: string;

  /** Texto livre ou, na compra de um item, o nome do item. */
  description!: string;
  category!: ExpenseCategory;

  /** Valor total em reais. */
  amount!: number;

  /** Data da despesa (`AAAA-MM-DD`). */
  date!: string;
  recurring!: boolean;

  /** `scheduled` se a data é futura em São Paulo; senão, `posted`. */
  status!: ExpenseStatus;

  /** Os campos abaixo são `null` quando a despesa não é a compra de um item cadastrado. */
  item!: ExpenseItemResponseDto | null;
  packageCount!: number | null;
  packageSize!: number | null;
  packageUnit!: PackageUnit | null;
  packagePrice!: number | null;
  supplier!: string | null;

  /** Quantidade total comprada, em `quantityUnit`. */
  totalQuantity!: number | null;

  /** `kg`, `l` ou `un`. */
  quantityUnit!: PackageUnit | null;

  /** Custo em reais por `quantityUnit`, com até 4 casas. */
  unitCost!: number | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export function toExpenseItemResponse(item: ExpenseItem): ExpenseItemResponseDto {
  return { id: item.id, name: item.name, baseUnit: item.baseUnit };
}

export function toExpenseResponse(
  expense: Expense,
  today: string = businessToday(),
): ExpenseResponseDto {
  const { packageCount, packageSize, packageUnit, packagePrice } = expense;
  const summary =
    packageCount && packageSize && packageUnit && packagePrice
      ? summarizePackages(packageCount, packageSize, packageUnit, packagePrice)
      : { totalQuantity: null, quantityUnit: null, unitCost: null };
  return {
    id: expense.id,
    companyId: expense.companyId,
    createdById: expense.createdById,
    description: expense.description,
    category: expense.category,
    amount: expense.amount,
    date: expense.date,
    recurring: expense.recurring,
    status: expense.date > today ? ExpenseStatus.Scheduled : ExpenseStatus.Posted,
    item: expense.item ? toExpenseItemResponse(expense.item) : null,
    packageCount: packageCount ?? null,
    packageSize: packageSize ?? null,
    packageUnit: packageUnit ?? null,
    packagePrice: packagePrice ?? null,
    supplier: expense.supplier ?? null,
    ...summary,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  };
}
