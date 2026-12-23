import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Company } from '../../companies/entities/company.entity';
import {
  AppearanceBackground,
  AppearanceTheme,
  BodyFont,
  FontSize,
  HeadingFont,
} from './appearance-options.enum';

/** Visual da empresa (no máximo uma linha por empresa). Sem linha, vale o tema padrão. */
@Entity('company_appearance')
@Check('CHK_company_appearance_primary_color', `"primary_color" ~ '^#[0-9a-f]{6}$'`)
@Check('CHK_company_appearance_accent_color', `"accent_color" ~ '^#[0-9a-f]{6}$'`)
export class CompanyAppearance {
  @PrimaryColumn({
    name: 'company_id',
    type: 'uuid',
    primaryKeyConstraintName: 'PK_company_appearance',
  })
  companyId!: string;

  @OneToOne(() => Company, (company) => company.appearance, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'FK_company_appearance_company' })
  company?: Company;

  /** Tema em uso. Os campos abaixo só valem com `custom` e são mantidos ao trocar de tema. */
  @Column({ type: 'varchar', length: 30, default: AppearanceTheme.Sweet })
  theme!: AppearanceTheme;

  /** `#rrggbb` minúsculo. Depois de preenchida, não volta a ser nula. */
  @Column({ name: 'primary_color', type: 'varchar', length: 7, nullable: true })
  primaryColor!: string | null;

  @Column({ name: 'accent_color', type: 'varchar', length: 7, nullable: true })
  accentColor!: string | null;

  @Column({ type: 'varchar', length: 30, default: AppearanceBackground.White })
  background!: AppearanceBackground;

  @Column({
    name: 'heading_font',
    type: 'varchar',
    length: 30,
    default: HeadingFont.PlayfairDisplay,
  })
  headingFont!: HeadingFont;

  @Column({ name: 'body_font', type: 'varchar', length: 30, default: BodyFont.DmSans })
  bodyFont!: BodyFont;

  @Column({ name: 'font_size', type: 'varchar', length: 30, default: FontSize.Normal })
  fontSize!: FontSize;

  /** Os bytes ficam fora das consultas comuns; só a rota da imagem os lê. */
  @Column({ type: 'bytea', nullable: true, select: false })
  logo?: Buffer | null;

  @Column({ name: 'logo_mime_type', type: 'varchar', length: 30, nullable: true, select: false })
  logoMimeType?: string | null;

  @Column({ name: 'logo_updated_at', type: 'timestamptz', nullable: true })
  logoUpdatedAt!: Date | null;

  @Column({ type: 'bytea', nullable: true, select: false })
  cover?: Buffer | null;

  @Column({ name: 'cover_mime_type', type: 'varchar', length: 30, nullable: true, select: false })
  coverMimeType?: string | null;

  @Column({ name: 'cover_updated_at', type: 'timestamptz', nullable: true })
  coverUpdatedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
