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
import { ExpenseItem } from './expense-item.entity';
import { PackageUnit } from './package-unit.enum';

@Entity('expenses')
@Index('IDX_expenses_company_date', ['companyId', 'date'])
@Check('CHK_expenses_amount', '"amount" > 0')
@Check(
  'CHK_expenses_package',
  `num_nonnulls("item_id", "package_count", "package_size", "package_unit", "package_price") IN (0, 5)
    AND "package_count" > 0 AND "package_size" > 0 AND "package_price" > 0`,
)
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

  /** Texto livre ou, na compra de um item cadastrado, o nome do item. */
  @Column({ type: 'varchar', length: 120 })
  description!: string;

  @Column({ type: 'enum', enum: ExpenseCategory, enumName: 'expense_category' })
  category!: ExpenseCategory;

  /** Valor em reais. Na compra de um item, é pacotes × valor por pacote. */
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: decimalTransformer })
  amount!: number;

  /** Data da despesa, sem hora (`AAAA-MM-DD`). */
  @Column({ name: 'expense_date', type: 'date' })
  date!: string;

  /** Conta fixa que se repete todo mês. */
  @Column({ type: 'boolean', default: false })
  recurring!: boolean;

  /** Item comprado. Vazio nas outras categorias e nos lançamentos anteriores ao cadastro de itens. */
  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId!: string | null;

  @ManyToOne(() => ExpenseItem, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'item_id', foreignKeyConstraintName: 'FK_expenses_item' })
  item?: ExpenseItem | null;

  /** Quantidade de pacotes. */
  @Column({ name: 'package_count', type: 'integer', nullable: true })
  packageCount!: number | null;

  /** Tamanho de um pacote, em `packageUnit`. */
  @Column({
    name: 'package_size',
    type: 'numeric',
    precision: 12,
    scale: 3,
    nullable: true,
    transformer: decimalTransformer,
  })
  packageSize!: number | null;

  @Column({
    name: 'package_unit',
    type: 'enum',
    enum: PackageUnit,
    enumName: 'expense_package_unit',
    nullable: true,
  })
  packageUnit!: PackageUnit | null;

  /** Valor de um pacote, em reais. */
  @Column({
    name: 'package_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  packagePrice!: number | null;

  /** Fornecedor ou marca. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  supplier!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
