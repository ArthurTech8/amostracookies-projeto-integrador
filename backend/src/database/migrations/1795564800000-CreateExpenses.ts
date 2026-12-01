import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateExpenses1795564800000 implements MigrationInterface {
  name = 'CreateExpenses1795564800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."expense_category" AS ENUM('fixed_bills', 'ingredients', 'packaging', 'transport', 'maintenance', 'other')`,
    );

    await queryRunner.query(`
      CREATE TABLE "expenses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "created_by" uuid NOT NULL,
        "description" character varying(120) NOT NULL,
        "category" "public"."expense_category" NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "expense_date" date NOT NULL,
        "recurring" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_expenses" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_expenses_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_expenses_company" FOREIGN KEY ("company_id")
          REFERENCES "companies" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_expenses_created_by" FOREIGN KEY ("created_by")
          REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_expenses_company_date" ON "expenses" ("company_id", "expense_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_expenses_company_date"`);
    await queryRunner.query(`DROP TABLE "expenses"`);
    await queryRunner.query(`DROP TYPE "public"."expense_category"`);
  }
}
