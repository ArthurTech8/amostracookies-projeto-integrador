import type { QueryRunner } from 'typeorm';
import { parseBarcode } from '../modules/products/barcode';
import { AddBarcodeToProducts1795651200000 } from './migrations/1795651200000-AddBarcodeToProducts';

/**
 * QueryRunner falso: registra o SQL e devolve os produtos existentes no SELECT.
 * A migration só usa `query`; o spec fica fora da pasta `migrations` para o TypeORM não carregá-lo.
 */
function fakeQueryRunner(existing: { id: string; company_id: string }[]) {
  const queries: { sql: string; params?: unknown[] }[] = [];
  const runner = {
    query: (sql: string, params?: unknown[]): Promise<{ id: string; company_id: string }[]> => {
      queries.push({ sql, params });
      return Promise.resolve(sql.trim().startsWith('SELECT') ? existing : []);
    },
  };
  return { runner: runner as QueryRunner, queries };
}

/** Posição da última consulta que satisfaz o teste (-1 se nenhuma). */
function lastIndexWhere(items: string[], test: (sql: string) => boolean): number {
  return items.reduce((last, sql, index) => (test(sql) ? index : last), -1);
}

describe('AddBarcodeToProducts (migration)', () => {
  it('dá um EAN-13 interno para cada produto existente, numerado por empresa, antes do NOT NULL', async () => {
    const { runner, queries } = fakeQueryRunner([
      { id: 'a1', company_id: 'empresa-a' },
      { id: 'a2', company_id: 'empresa-a' },
      { id: 'b1', company_id: 'empresa-b' },
    ]);

    await new AddBarcodeToProducts1795651200000().up(runner);

    const updates = queries.filter((q) => q.sql.startsWith('UPDATE'));
    expect(updates.map((q) => q.params)).toEqual([
      ['2000000000015', 'a1'],
      ['2000000000022', 'a2'],
      ['2000000000015', 'b1'], // cada empresa tem a própria sequência
    ]);
    for (const update of updates) {
      expect(parseBarcode(String(update.params?.[0])).ok).toBe(true);
    }

    const order = queries.map((q) => q.sql);
    const lastUpdate = lastIndexWhere(order, (sql) => sql.startsWith('UPDATE'));
    const notNull = order.findIndex((sql) => sql.includes('SET NOT NULL'));
    const uniqueIndex = order.findIndex((sql) => sql.includes('UQ_products_company_barcode'));
    expect(notNull).toBeGreaterThan(lastUpdate);
    expect(uniqueIndex).toBeGreaterThan(notNull);
  });

  it('funciona com a tabela vazia', async () => {
    const { runner, queries } = fakeQueryRunner([]);

    await new AddBarcodeToProducts1795651200000().up(runner);

    expect(queries.some((q) => q.sql.startsWith('UPDATE'))).toBe(false);
    expect(queries.some((q) => q.sql.includes('SET NOT NULL'))).toBe(true);
  });

  it('down remove o índice, as colunas e o tipo', async () => {
    const { runner, queries } = fakeQueryRunner([]);

    await new AddBarcodeToProducts1795651200000().down(runner);

    expect(queries.map((q) => q.sql)).toEqual([
      'DROP INDEX "public"."UQ_products_company_barcode"',
      'ALTER TABLE "products" DROP COLUMN "barcode_type"',
      'ALTER TABLE "products" DROP COLUMN "barcode"',
      'DROP TYPE "public"."product_barcode_type"',
    ]);
  });
});
