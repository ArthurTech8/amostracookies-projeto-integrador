import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Status da venda. As vendas que já existem ficam como concluídas. */
export class AddStatusToSales1796428800000 implements MigrationInterface {
  name = 'AddStatusToSales1796428800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."sale_status" AS ENUM('pending_payment', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD "status" "public"."sale_status" NOT NULL DEFAULT 'completed'`,
    );
  }

  /** Só reverte se todas as vendas estiverem concluídas: sem o status, as outras virariam faturamento. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = (await queryRunner.query(
      `SELECT COUNT(*) AS "count" FROM "sales" WHERE "status" <> 'completed'`,
    )) as { count: string }[];
    if (Number(count) > 0) {
      throw new Error(
        'Há vendas pendentes ou canceladas: reverter esta migration as contaria como concluídas.',
      );
    }
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "public"."sale_status"`);
  }
}
