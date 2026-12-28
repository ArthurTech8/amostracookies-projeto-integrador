import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cadastro de ingredientes e embalagens e os dados do pacote comprado em cada despesa.
 * As despesas que já existem não são alteradas: ficam com os campos novos vazios.
 */
export class AddItemsAndPackagesToExpenses1796256000000 implements MigrationInterface {
  name = 'AddItemsAndPackagesToExpenses1796256000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."expense_item_base_unit" AS ENUM('g', 'ml', 'un')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."expense_package_unit" AS ENUM('kg', 'g', 'l', 'ml', 'un')`,
    );
    await queryRunner.query(`
      CREATE TABLE "expense_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "name" character varying(80) NOT NULL,
        "name_key" character varying(160) NOT NULL,
        "base_unit" "public"."expense_item_base_unit" NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_expense_items" PRIMARY KEY ("id"),
        CONSTRAINT "FK_expense_items_company" FOREIGN KEY ("company_id")
          REFERENCES "companies" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_expense_items_company_name_key" ON "expense_items" ("company_id", "name_key")`,
    );
    await queryRunner.query(`
      ALTER TABLE "expenses"
        ADD "item_id" uuid,
        ADD "package_count" integer,
        ADD "package_size" numeric(12,3),
        ADD "package_unit" "public"."expense_package_unit",
        ADD "package_price" numeric(12,2),
        ADD "supplier" character varying(80),
        ADD CONSTRAINT "CHK_expenses_package" CHECK (
          num_nonnulls("item_id", "package_count", "package_size", "package_unit", "package_price") IN (0, 5)
          AND "package_count" > 0 AND "package_size" > 0 AND "package_price" > 0
        ),
        ADD CONSTRAINT "FK_expenses_item" FOREIGN KEY ("item_id")
          REFERENCES "expense_items" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
  }

  /** Só reverte sem itens cadastrados: apagar as colunas perderia os dados dos pacotes. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(
      `SELECT COUNT(*) AS "count" FROM "expense_items"`,
    )) as { count: string }[];
    if (Number(count) > 0) {
      throw new Error('Há itens de despesa cadastrados: reverter esta migration perderia dados.');
    }
    await queryRunner.query(`
      ALTER TABLE "expenses"
        DROP CONSTRAINT "FK_expenses_item",
        DROP CONSTRAINT "CHK_expenses_package",
        DROP COLUMN "supplier",
        DROP COLUMN "package_price",
        DROP COLUMN "package_unit",
        DROP COLUMN "package_size",
        DROP COLUMN "package_count",
        DROP COLUMN "item_id"
    `);
    await queryRunner.query(`DROP TABLE "expense_items"`);
    await queryRunner.query(`DROP TYPE "public"."expense_package_unit"`);
    await queryRunner.query(`DROP TYPE "public"."expense_item_base_unit"`);
  }
}
