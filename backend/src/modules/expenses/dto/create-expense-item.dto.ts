import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { BaseUnit } from '../entities/base-unit.enum';

/** Remove espaços das pontas e junta os repetidos do meio. */
function toSingleSpaced({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
}

export class CreateExpenseItemDto {
  @Transform(toSingleSpaced)
  @IsString({ message: 'O nome do item deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe o nome do item.' })
  @MaxLength(80, { message: 'O nome do item deve ter no máximo 80 caracteres.' })
  name!: string;

  /** `g` (peso), `ml` (volume) ou `un` (unidade). */
  @IsEnum(BaseUnit, { message: 'A unidade base deve ser g, ml ou un.' })
  baseUnit!: BaseUnit;
}
