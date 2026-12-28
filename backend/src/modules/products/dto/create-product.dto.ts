import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { toTrimmed } from '../../../common/validation/patterns';
import { QUANTITY_DECIMALS } from '../../../common/utils/quantity';
import { MeasureUnit } from '../entities/measure-unit.enum';
import { IsBarcode } from './is-barcode.validator';

/** Maior valor que cabe em `numeric(12,2)`. */
export const MAX_MONEY = 9_999_999_999.99;
export const MAX_STOCK = 1_000_000;

export class CreateProductDto {
  @Transform(toTrimmed)
  @IsString({ message: 'O nome do produto deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe o nome do produto.' })
  @Length(2, 80, { message: 'O nome do produto deve ter entre 2 e 80 caracteres.' })
  name!: string;

  @Transform(toTrimmed)
  @IsString({ message: 'A categoria deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe a categoria.' })
  @MaxLength(60, { message: 'A categoria deve ter no máximo 60 caracteres.' })
  category!: string;

  /**
   * Código de barras de fábrica (EAN-13, EAN-8, UPC-A) ou de fornecedor (Code 128).
   * Todo produto tem código: se não for enviado, o sistema gera um EAN-13 interno (prefixo 20).
   * Pode ser trocado por outro código válido, mas nunca removido (`null` é recusado).
   */
  @ValidateIf((_dto: object, value: unknown) => value !== undefined)
  @Transform(toTrimmed)
  @IsBarcode()
  barcode?: string;

  @IsOptional()
  @Transform(toTrimmed)
  @IsString({ message: 'A descrição deve ser um texto.' })
  @MaxLength(500, { message: 'A descrição deve ter no máximo 500 caracteres.' })
  description?: string;

  /** `unit` (por unidade) ou `kg` (por peso). Padrão: `unit`. */
  @IsOptional()
  @IsEnum(MeasureUnit, { message: 'A unidade de venda deve ser unit ou kg.' })
  measureUnit?: MeasureUnit;

  /** Custo em reais por unidade ou por kg, com até 2 casas decimais. */
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'O custo deve ser um número com até 2 casas decimais.' },
  )
  @Min(0, { message: 'O custo não pode ser negativo.' })
  @Max(MAX_MONEY, { message: 'O custo é maior que o permitido.' })
  cost!: number;

  /** Preço de venda em reais por unidade ou por kg, com até 2 casas decimais. */
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'O preço deve ser um número com até 2 casas decimais.' },
  )
  @Min(0.01, { message: 'O preço de venda deve ser maior que zero.' })
  @Max(MAX_MONEY, { message: 'O preço é maior que o permitido.' })
  price!: number;

  /** Estoque inicial: inteiro por unidade, ou em kg com até 3 casas. Padrão: 0. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: QUANTITY_DECIMALS, allowNaN: false, allowInfinity: false },
    { message: 'O estoque deve ser um número com até 3 casas decimais.' },
  )
  @Min(0, { message: 'O estoque não pode ser negativo.' })
  @Max(MAX_STOCK, { message: 'O estoque é maior que o permitido.' })
  stock?: number;

  /** Alerta de estoque mínimo, na mesma unidade do estoque. Padrão: 0. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: QUANTITY_DECIMALS, allowNaN: false, allowInfinity: false },
    { message: 'O estoque mínimo deve ser um número com até 3 casas decimais.' },
  )
  @Min(0, { message: 'O estoque mínimo não pode ser negativo.' })
  @Max(MAX_STOCK, { message: 'O estoque mínimo é maior que o permitido.' })
  minStock?: number;

  /** Padrão: true. */
  @IsOptional()
  @IsBoolean({ message: 'O campo active deve ser verdadeiro ou falso.' })
  active?: boolean;
}
