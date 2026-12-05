import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ValidateIf } from 'class-validator';
import { toTrimmed } from '../../../common/validation/patterns';
import { CreateProductDto } from './create-product.dto';
import { IsBarcode } from './is-barcode.validator';

/** Todos os campos são opcionais; só os enviados são alterados. */
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['barcode'] as const),
) {
  /**
   * Novo código de barras. Fica fora do `PartialType` porque ele marca os campos com `@IsOptional()`,
   * que deixaria passar `null`: o código é obrigatório e pode ser trocado, mas nunca removido.
   */
  @ValidateIf((_dto: object, value: unknown) => value !== undefined)
  @Transform(toTrimmed)
  @IsBarcode()
  barcode?: string;
}
