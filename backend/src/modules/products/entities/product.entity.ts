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
import { BarcodeType } from './barcode-type.enum';
import { MeasureUnit } from './measure-unit.enum';

@Entity('products')
@Index('IDX_products_company', ['companyId'])
@Index('UQ_products_company_barcode', ['companyId', 'barcode'], { unique: true })
@Check('CHK_products_cost', '"cost" >= 0')
@Check('CHK_products_price', '"price" > 0')
@Check('CHK_products_stock', '"stock" >= 0')
@Check('CHK_products_min_stock', '"min_stock" >= 0')
export class Product {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_products' })
  id!: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId!: string;

  @ManyToOne(() => Company, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'FK_products_company' })
  company?: Company;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 60 })
  category!: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  description!: string;

  /** Código de barras, único dentro da empresa (duas empresas podem usar o mesmo código). */
  @Column({ type: 'varchar', length: 48 })
  barcode!: string;

  @Column({
    name: 'barcode_type',
    type: 'enum',
    enum: BarcodeType,
    enumName: 'product_barcode_type',
  })
  barcodeType!: BarcodeType;

  /** Por unidade ou por kg. Define a unidade de custo, preço e estoque. */
  @Column({
    name: 'measure_unit',
    type: 'enum',
    enum: MeasureUnit,
    enumName: 'product_measure_unit',
    default: MeasureUnit.Unit,
  })
  measureUnit!: MeasureUnit;

  /** Custo em reais, por unidade ou por kg. */
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: decimalTransformer })
  cost!: number;

  /** Preço de venda em reais, por unidade ou por kg. */
  @Column({ type: 'numeric', precision: 12, scale: 2, transformer: decimalTransformer })
  price!: number;

  /** Quantidade disponível, em unidades ou kg. */
  @Column({
    type: 'numeric',
    precision: 10,
    scale: 3,
    default: 0,
    transformer: decimalTransformer,
  })
  stock!: number;

  /** Abaixo ou igual a este valor, o produto entra no alerta de estoque. */
  @Column({
    name: 'min_stock',
    type: 'numeric',
    precision: 10,
    scale: 3,
    default: 0,
    transformer: decimalTransformer,
  })
  minStock!: number;

  /** Produto excluído pelo usuário fica inativo, para preservar o histórico. */
  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
