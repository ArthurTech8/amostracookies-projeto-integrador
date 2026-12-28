import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Company } from '../../companies/entities/company.entity';
import { BaseUnit } from './base-unit.enum';

export const EXPENSE_ITEM_UNIQUE_INDEX = 'UQ_expense_items_company_name_key';

/** Ingrediente ou embalagem que a empresa compra. Não tem ligação com o estoque de produtos. */
@Entity('expense_items')
@Index(EXPENSE_ITEM_UNIQUE_INDEX, ['companyId', 'nameKey'], { unique: true })
export class ExpenseItem {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_expense_items' })
  id!: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId!: string;

  @ManyToOne(() => Company, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'FK_expense_items_company' })
  company?: Company;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  /** Nome sem acentos, maiúsculas e espaços, para impedir itens repetidos. */
  @Column({ name: 'name_key', type: 'varchar', length: 160 })
  nameKey!: string;

  @Column({ name: 'base_unit', type: 'enum', enum: BaseUnit, enumName: 'expense_item_base_unit' })
  baseUnit!: BaseUnit;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
