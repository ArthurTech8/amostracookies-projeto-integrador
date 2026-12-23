import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Visual de cada empresa. Empresa sem linha usa o tema padrão, então nada muda para as existentes. */
export class CreateCompanyAppearance1796083200000 implements MigrationInterface {
  name = 'CreateCompanyAppearance1796083200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "company_appearance" (
        "company_id" uuid NOT NULL,
        "theme" character varying(30) NOT NULL DEFAULT 'sweet',
        "primary_color" character varying(7),
        "accent_color" character varying(7),
        "background" character varying(30) NOT NULL DEFAULT 'white',
        "heading_font" character varying(30) NOT NULL DEFAULT 'playfair_display',
        "body_font" character varying(30) NOT NULL DEFAULT 'dm_sans',
        "font_size" character varying(30) NOT NULL DEFAULT 'normal',
        "logo" bytea,
        "logo_mime_type" character varying(30),
        "logo_updated_at" TIMESTAMP WITH TIME ZONE,
        "cover" bytea,
        "cover_mime_type" character varying(30),
        "cover_updated_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_company_appearance" PRIMARY KEY ("company_id"),
        CONSTRAINT "CHK_company_appearance_primary_color" CHECK ("primary_color" ~ '^#[0-9a-f]{6}$'),
        CONSTRAINT "CHK_company_appearance_accent_color" CHECK ("accent_color" ~ '^#[0-9a-f]{6}$'),
        CONSTRAINT "FK_company_appearance_company" FOREIGN KEY ("company_id")
          REFERENCES "companies" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "company_appearance"`);
  }
}
