import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../common/transformers/decimal.transformer';
import { MeasureUnit } from '../../products/entities/measure-unit.enum';
import { Product } from '../../products/entities/product.entity';
import { Sale } from './sale.entity';

/** Item de uma venda. Nome, unidade, preço e custo são copiados do produto no momento da venda. */
@Entity('sale_items')
@Index('IDX_sale_items_sale', ['saleId'])
@Index('IDX_sale_items_product', ['productId'])
@Check('CHK_sale_items_quantity', '"quantity" > 0')
export class SaleItem {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_sale_items' })
  id!: string;

  @Column({ name: 'sale_id', type: 'uuid' })
  saleId!: string;

  @ManyToOne(() => Sale, (sale) => sale.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sale_id', foreignKeyConstraintName: 'FK_sale_items_sale' })
  sale?: Sale;

  @Column({ name: 'product_id', type: 'uuid' })
  productId!: string;

  @ManyToOne(() => Product, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id', foreignKeyConstraintName: 'FK_sale_items_product' })
  product?: Product;

  @Column({ name: 'product_name', type: 'varchar', length: 80 })
  productName!: string;

  /** Unidade de medida do produto no momento da venda. */
  @Column({
    name: 'measure_unit',
    type: 'enum',
    enum: MeasureUnit,
    enumName: 'product_measure_unit',
    default: MeasureUnit.Unit,
  })
  measureUnit!: MeasureUnit;

  /** Quantidade vendida, em unidades ou kg. */
  @Column({ type: 'numeric', precision: 10, scale: 3, transformer: decimalTransformer })
  quantity!: number;

  /** Preço de venda em reais, por unidade ou por kg. */
  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitPrice!: number;

  /** Custo em reais, por unidade ou por kg. */
  @Column({
    name: 'unit_cost',
    type: 'numeric',
    precision: 12,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitCost!: number;
}
