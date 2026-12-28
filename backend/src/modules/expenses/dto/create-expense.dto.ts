import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { QUANTITY_DECIMALS } from '../../../common/utils/quantity';
import { toTrimmed } from '../../../common/validation/patterns';
import { MAX_MONEY } from '../../products/dto/create-product.dto';
import { ExpenseCategory } from '../entities/expense-category.enum';
import { PackageUnit } from '../entities/package-unit.enum';

export const MAX_PACKAGE_COUNT = 100_000;
export const MAX_PACKAGE_SIZE = 1_000_000;

/** Pode ficar de fora, mas não pode vir como `null`. */
const IfSent = () => ValidateIf((_dto: object, value: unknown) => value !== undefined);

/**
 * O formato de cada campo é validado aqui; quais são obrigatórios depende da categoria e é
 * conferido no serviço: ingredientes e embalagens pedem o item e o pacote; as outras, descrição e valor.
 */
export class CreateExpenseDto {
  /** Obrigatória nas categorias sem item. Na compra de um item, a API grava o nome do item. */
  @IfSent()
  @Transform(toTrimmed)
  @IsString({ message: 'A descrição deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe a descrição da despesa.' })
  @MaxLength(120, { message: 'A descrição deve ter no máximo 120 caracteres.' })
  description?: string;

  @IsEnum(ExpenseCategory, {
    message: `Selecione a categoria da despesa. Opções: ${Object.values(ExpenseCategory).join(', ')}.`,
  })
  category!: ExpenseCategory;

  /** Valor em reais, com até 2 casas decimais. Na compra de um item, é ignorado: a API calcula. */
  @IfSent()
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'O valor deve ser um número com até 2 casas decimais.' },
  )
  @Min(0.01, { message: 'O valor da despesa deve ser maior que zero.' })
  @Max(MAX_MONEY, { message: 'O valor é maior que o permitido.' })
  amount?: number;

  /** Data da despesa no formato `AAAA-MM-DD`. Data futura (em São Paulo) agenda a despesa. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Informe a data da despesa no formato AAAA-MM-DD.' })
  @IsISO8601({ strict: true }, { message: 'A data da despesa é inválida.' })
  date!: string;

  /** Padrão: false. É só uma marcação: não gera repetições. */
  @IsOptional()
  @IsBoolean({ message: 'O campo recurring deve ser verdadeiro ou falso.' })
  recurring?: boolean;

  /** Item cadastrado em `/expense-items`. */
  @IfSent()
  @IsUUID(undefined, { message: 'O item informado é inválido.' })
  itemId?: string;

  /** Quantidade de pacotes. */
  @IfSent()
  @IsInt({ message: 'A quantidade de pacotes deve ser um número inteiro.' })
  @Min(1, { message: 'A quantidade de pacotes deve ser maior que zero.' })
  @Max(MAX_PACKAGE_COUNT, { message: 'A quantidade de pacotes é maior que a permitida.' })
  packageCount?: number;

  /** Tamanho de um pacote, com até 3 casas decimais, em `packageUnit`. */
  @IfSent()
  @IsNumber(
    { maxDecimalPlaces: QUANTITY_DECIMALS, allowNaN: false, allowInfinity: false },
    { message: 'O tamanho do pacote deve ser um número com até 3 casas decimais.' },
  )
  @Min(0.001, { message: 'O tamanho do pacote deve ser maior que zero.' })
  @Max(MAX_PACKAGE_SIZE, { message: 'O tamanho do pacote é maior que o permitido.' })
  packageSize?: number;

  /** `kg` ou `g` para item em g; `l` ou `ml` para item em ml; `un` para item em un. */
  @IfSent()
  @IsEnum(PackageUnit, { message: 'A unidade do pacote deve ser kg, g, l, ml ou un.' })
  packageUnit?: PackageUnit;

  /** Valor de um pacote em reais, com até 2 casas decimais. */
  @IfSent()
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'O valor por pacote deve ser um número com até 2 casas decimais.' },
  )
  @Min(0.01, { message: 'O valor por pacote deve ser maior que zero.' })
  @Max(MAX_MONEY, { message: 'O valor por pacote é maior que o permitido.' })
  packagePrice?: number;

  /** Fornecedor ou marca, opcional. Vazio ou `null` apaga. */
  @IsOptional()
  @Transform(toTrimmed)
  @IsString({ message: 'O fornecedor deve ser um texto.' })
  @MaxLength(80, { message: 'O fornecedor deve ter no máximo 80 caracteres.' })
  supplier?: string | null;
}
