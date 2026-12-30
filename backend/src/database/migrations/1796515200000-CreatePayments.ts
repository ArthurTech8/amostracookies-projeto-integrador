import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Cobranças Pix das vendas no Mercado Pago. */
export class CreatePayments1796515200000 implements MigrationInterface {
  name = 'CreatePayments1796515200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."payment_status" AS ENUM('pending', 'approved', 'cancelled')`,
    );
    await queryRunner.query(`
      CREATE TABLE "payments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "sale_id" uuid NOT NULL,
        "status" "public"."payment_status" NOT NULL DEFAULT 'pending',
        "amount" numeric(12,2) NOT NULL,
        "provider_order_id" character varying(64),
        "idempotency_key" uuid NOT NULL,
        "qr_code" text,
        "qr_code_base64" text,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "last_checked_at" TIMESTAMP WITH TIME ZONE,
        "paid_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_payments" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_payments_amount" CHECK ("amount" > 0),
        CONSTRAINT "FK_payments_company" FOREIGN KEY ("company_id")
          REFERENCES "companies" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_payments_sale" FOREIGN KEY ("sale_id")
          REFERENCES "sales" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_payments_sale" ON "payments" ("sale_id")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_payments_provider_order" ON "payments" ("provider_order_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payments_status_expires" ON "payments" ("status", "expires_at")`,
    );
  }

  /** Só reverte sem cobranças: elas ligam a venda ao pagamento no Mercado Pago. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(`SELECT COUNT(*) AS "count" FROM "payments"`)) as {
      count: string;
    }[];
    if (Number(count) > 0) {
      throw new Error('Há cobranças Pix registradas: reverter esta migration as apagaria.');
    }
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`DROP TYPE "public"."payment_status"`);
  }
}
