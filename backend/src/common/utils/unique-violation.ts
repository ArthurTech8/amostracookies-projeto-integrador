import { QueryFailedError } from 'typeorm';

/** O erro é a violação deste índice único do PostgreSQL (ex.: dois cadastros iguais ao mesmo tempo)? */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: unknown; constraint?: unknown };
  return driverError.code === '23505' && driverError.constraint === constraint;
}
