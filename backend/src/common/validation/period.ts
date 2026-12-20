import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/** Data sem hora no formato `AAAA-MM-DD`. */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Maior período aceito nas consultas por data (um ano, contando ano bissexto). */
export const MAX_PERIOD_DAYS = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Quantos dias o período tem, contando o primeiro e o último dia. */
export function periodLengthInDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** Lê as duas datas do período; devolve `null` se o formato for validado por outro decorator. */
function readPeriod(value: unknown, args: ValidationArguments): [string, string] | null {
  const [startField] = args.constraints as [string];
  const start = (args.object as Record<string, unknown>)[startField];
  if (typeof start !== 'string' || typeof value !== 'string') return null;
  if (!ISO_DATE_PATTERN.test(start) || !ISO_DATE_PATTERN.test(value)) return null;
  if (Number.isNaN(periodLengthInDays(start, value))) return null;
  return [start, value];
}

/** A data final do período não pode ser anterior à data do campo `startField`. */
export function IsNotBeforeDate(
  startField: string,
  options?: ValidationOptions,
): PropertyDecorator {
  return (object, propertyName) => {
    registerDecorator({
      name: 'isNotBeforeDate',
      target: object.constructor,
      propertyName: propertyName.toString(),
      constraints: [startField],
      options,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const period = readPeriod(value, args);
          return period === null || periodLengthInDays(...period) >= 1;
        },
      },
    });
  };
}

/** O período entre `startField` e esta data pode ter no máximo `maxDays` dias. */
export function MaxPeriodDays(
  startField: string,
  maxDays: number,
  options?: ValidationOptions,
): PropertyDecorator {
  return (object, propertyName) => {
    registerDecorator({
      name: 'maxPeriodDays',
      target: object.constructor,
      propertyName: propertyName.toString(),
      constraints: [startField, maxDays],
      options,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const period = readPeriod(value, args);
          return period === null || periodLengthInDays(...period) <= maxDays;
        },
      },
    });
  };
}
