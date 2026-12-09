import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Telas liberadas por usuário. Todos os usuários existentes recebem todas as telas,
 * para que ninguém perca acesso com a migration.
 */
export class AddAllowedScreensToUsers1795737600000 implements MigrationInterface {
  name = 'AddAllowedScreensToUsers1795737600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_screen" AS ENUM('dashboard', 'products', 'sales', 'expenses', 'reports')`,
    );
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD "allowed_screens" "public"."user_screen" array NOT NULL
        DEFAULT '{dashboard,products,sales,expenses,reports}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "allowed_screens"`);
    await queryRunner.query(`DROP TYPE "public"."user_screen"`);
  }
}
