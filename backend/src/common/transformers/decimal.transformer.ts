import type { ValueTransformer } from 'typeorm';

/**
 * Colunas `numeric` chegam do PostgreSQL como texto para não perder precisão.
 * Este transformer devolve `number` para a API (dinheiro com 2 casas, quantidades com 3).
 */
export const decimalTransformer: ValueTransformer = {
  to: (value: number | null | undefined): number | null | undefined => value,
  from: (value: string | null): number | null => (value === null ? null : Number(value)),
};
