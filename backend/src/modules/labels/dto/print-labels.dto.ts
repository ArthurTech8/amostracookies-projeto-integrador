import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAX_LABEL_PRODUCTS = 100;
export const MAX_LABELS_PER_PRODUCT = 500;
/** Soma das quantidades de um pedido: protege a impressora e o navegador de lotes enormes. */
export const MAX_LABELS_PER_PRINT = 1000;

export class PrintLabelItemDto {
  @IsUUID('all', { message: 'Produto inválido.' })
  productId!: string;

  /** Quantas etiquetas imprimir deste produto. */
  @IsInt({ message: 'A quantidade de etiquetas deve ser um número inteiro.' })
  @Min(1, { message: 'A quantidade de etiquetas deve ser maior que zero.' })
  @Max(MAX_LABELS_PER_PRODUCT, {
    message: `Imprima no máximo ${MAX_LABELS_PER_PRODUCT} etiquetas por produto de cada vez.`,
  })
  quantity!: number;
}

/** Produtos e quantidades. Nome, preço e código vêm do cadastro do produto, não da requisição. */
export class PrintLabelsDto {
  @IsArray({ message: 'Os produtos das etiquetas devem ser uma lista.' })
  @ArrayNotEmpty({ message: 'Escolha pelo menos um produto.' })
  @ArrayMaxSize(MAX_LABEL_PRODUCTS, {
    message: `Escolha no máximo ${MAX_LABEL_PRODUCTS} produtos de cada vez.`,
  })
  @ArrayUnique((item: PrintLabelItemDto) => item.productId, {
    message: 'Cada produto deve aparecer uma vez só na lista.',
  })
  @ValidateNested({ each: true })
  @Type(() => PrintLabelItemDto)
  items!: PrintLabelItemDto[];
}
