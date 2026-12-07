import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches, ValidateIf } from 'class-validator';
import {
  IsNotBeforeDate,
  ISO_DATE_PATTERN,
  MAX_PERIOD_DAYS,
  MaxPeriodDays,
} from '../validation/period';

const IsPeriodStart = () =>
  applyDecorators(
    Matches(ISO_DATE_PATTERN, { message: 'Informe a data inicial (from) no formato AAAA-MM-DD.' }),
    IsISO8601({ strict: true }, { message: 'A data inicial (from) é inválida.' }),
  );

const IsPeriodEnd = () =>
  applyDecorators(
    Matches(ISO_DATE_PATTERN, { message: 'Informe a data final (to) no formato AAAA-MM-DD.' }),
    IsISO8601({ strict: true }, { message: 'A data final (to) é inválida.' }),
    IsNotBeforeDate('from', {
      message: 'A data final (to) não pode ser anterior à data inicial (from).',
    }),
    MaxPeriodDays('from', MAX_PERIOD_DAYS, {
      message: `O período pode ter no máximo ${MAX_PERIOD_DAYS} dias.`,
    }),
  );

/** Período obrigatório (query string `?from=AAAA-MM-DD&to=AAAA-MM-DD`), com os dois dias incluídos. */
export class PeriodQueryDto {
  /** Primeiro dia do período (`AAAA-MM-DD`). */
  @IsPeriodStart()
  from!: string;

  /** Último dia do período (`AAAA-MM-DD`), incluído na consulta. */
  @IsPeriodEnd()
  to!: string;
}

/** Período opcional para listagens: sem `from` e `to`, nada é filtrado; com um deles, o outro é obrigatório. */
export class OptionalPeriodQueryDto {
  /** Primeiro dia do período (`AAAA-MM-DD`). */
  @ValidateIf((query: OptionalPeriodQueryDto) => query.from !== undefined || query.to !== undefined)
  @IsPeriodStart()
  from?: string;

  /** Último dia do período (`AAAA-MM-DD`), incluído na consulta. */
  @ValidateIf((query: OptionalPeriodQueryDto) => query.from !== undefined || query.to !== undefined)
  @IsPeriodEnd()
  to?: string;
}
