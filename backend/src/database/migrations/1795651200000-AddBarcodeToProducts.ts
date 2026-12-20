import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dígito verificador GS1 (pesos 3 e 1 a partir da direita).
 * Cópia própria da migration: ela não pode mudar de comportamento se o código da aplicação mudar.
 */
function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * EAN-13 interno: prefixo 20 (uso interno da loja, reservado pela GS1) + sequência + verificador.
 * Não exportar: o TypeORM trata toda função exportada desta pasta como uma migration.
 */
function internalEan13(sequence: number): string {
  const body = `20${String(sequence).padStart(10, '0')}`;
  return `${body}${gs1CheckDigit(body)}`;
}

/**
 * Código de barras obrigatório e único por empresa.
 * Os produtos que já existem recebem um EAN-13 interno, numerado por empresa
 * na ordem de cadastro (2000000000015, 2000000000022...), antes de a coluna virar NOT NULL.
 */
export class AddBarcodeToProducts1795651200000 implements MigrationInterface {
  name = 'AddBarcodeToProducts1795651200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."product_barcode_type" AS ENUM('ean13', 'ean8', 'code128')`,
    );
    await queryRunner.query(`
      ALTER TABLE "products"
        ADD "barcode" character varying(48),
        ADD "barcode_type" "public"."product_barcode_type"
    `);

    const products = (await queryRunner.query(
      `SELECT "id", "company_id" FROM "products" ORDER BY "company_id", "created_at", "id"`,
    )) as { id: string; company_id: string }[];
    const nextSequence = new Map<string, number>();
    for (const product of products) {
      const sequence = (nextSequence.get(product.company_id) ?? 0) + 1;
      nextSequence.set(product.company_id, sequence);
      await queryRunner.query(
        `UPDATE "products" SET "barcode" = $1, "barcode_type" = 'ean13' WHERE "id" = $2`,
        [internalEan13(sequence), product.id],
      );
    }

    await queryRunner.query(`
      ALTER TABLE "products"
        ALTER COLUMN "barcode" SET NOT NULL,
        ALTER COLUMN "barcode_type" SET NOT NULL
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_products_company_barcode" ON "products" ("company_id", "barcode")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_products_company_barcode"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "barcode_type"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "barcode"`);
    await queryRunner.query(`DROP TYPE "public"."product_barcode_type"`);
  }
}
