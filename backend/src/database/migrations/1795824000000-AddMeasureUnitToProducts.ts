import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Produtos vendidos por peso. Os produtos e as vendas que já existem ficam como "por unidade".
 * Estoque e quantidade vendida passam a aceitar 3 casas decimais (gramas).
 */
export class AddMeasureUnitToProducts1795824000000 implements MigrationInterface {
  name = 'AddMeasureUnitToProducts1795824000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."product_measure_unit" AS ENUM('unit', 'kg')`);
    await queryRunner.query(`
      ALTER TABLE "products"
        ADD "measure_unit" "public"."product_measure_unit" NOT NULL DEFAULT 'unit',
        ALTER COLUMN "stock" TYPE numeric(10,3),
        ALTER COLUMN "min_stock" TYPE numeric(10,3)
    `);
    await queryRunner.query(`
      ALTER TABLE "sale_items"
        ADD "measure_unit" "public"."product_measure_unit" NOT NULL DEFAULT 'unit',
        ALTER COLUMN "quantity" TYPE numeric(10,3)
    `);
  }

  /** Só reverte sem produtos ou vendas por peso: voltar para inteiro arredondaria os dados. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(`
      SELECT (SELECT COUNT(*) FROM "products" WHERE "measure_unit" = 'kg')
           + (SELECT COUNT(*) FROM "sale_items" WHERE "measure_unit" = 'kg') AS "count"
    `)) as { count: string }[];
    if (Number(count) > 0) {
      throw new Error('Há produtos ou vendas por peso: reverter esta migration perderia dados.');
    }
    await queryRunner.query(`
      ALTER TABLE "sale_items"
        DROP COLUMN "measure_unit",
        ALTER COLUMN "quantity" TYPE integer
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
        DROP COLUMN "measure_unit",
        ALTER COLUMN "stock" TYPE integer,
        ALTER COLUMN "min_stock" TYPE integer
    `);
    await queryRunner.query(`DROP TYPE "public"."product_measure_unit"`);
  }
}
