import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../common/transformers/decimal.transformer';
import { Company } from '../../companies/entities/company.entity';
import { User } from '../../users/entities/user.entity';
import { ExpenseCategory } from './expense-category.enum';

@Entity('expenses')
@Index('IDX_expenses_company_date', ['companyId', 'date'])
@Check('CHK_expenses_amount', '"amount" > 0')
export class Expense {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_expenses' })
  id!: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId!: string;

  @ManyToOne(() => Company, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'FK_expenses_company' })
  company?: Company;

  /** Usuário que registrou a despesa. */
  @Column({ name: 'created_by', type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by', foreignKeyConstraintName: 'FK_expenses_created_by' })
  createdBy?: User;

  @Column({ type: 'varchar', length: 120 })
  description!: string;

  @Column({ type: 'enum', enum: ExpenseCategory, enumName: 'expense_category' })
  category!: ExpenseCategory;

  /** Valor em reais. */
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: decimalTransformer })
  amount!: number;

  /** Data da despesa, sem hora (`AAAA-MM-DD`). */
  @Column({ name: 'expense_date', type: 'date' })
  date!: string;

  /** Conta fixa que se repete todo mês. */
  @Column({ type: 'boolean', default: false })
  recurring!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
