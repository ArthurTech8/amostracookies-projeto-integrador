import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { toTrimmed } from '../../../common/validation/patterns';
import { MAX_MONEY } from '../../products/dto/create-product.dto';
import { ExpenseCategory } from '../entities/expense-category.enum';

export class CreateExpenseDto {
  @Transform(toTrimmed)
  @IsString({ message: 'A descrição deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe a descrição da despesa.' })
  @MaxLength(120, { message: 'A descrição deve ter no máximo 120 caracteres.' })
  description!: string;

  @IsEnum(ExpenseCategory, {
    message: `A categoria deve ser uma destas: ${Object.values(ExpenseCategory).join(', ')}.`,
  })
  category!: ExpenseCategory;

  /** Valor em reais, com até 2 casas decimais. */
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'O valor deve ser um número com até 2 casas decimais.' },
  )
  @Min(0.01, { message: 'O valor da despesa deve ser maior que zero.' })
  @Max(MAX_MONEY, { message: 'O valor é maior que o permitido.' })
  amount!: number;

  /** Data da despesa no formato `AAAA-MM-DD`. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Informe a data da despesa no formato AAAA-MM-DD.' })
  @IsISO8601({ strict: true }, { message: 'A data da despesa é inválida.' })
  date!: string;

  /** Padrão: false. */
  @IsOptional()
  @IsBoolean({ message: 'O campo recurring deve ser verdadeiro ou falso.' })
  recurring?: boolean;
}
