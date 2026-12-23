import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, Matches, ValidateIf } from 'class-validator';
import { toTrimmedLowercase } from '../../../common/validation/patterns';
import {
  AppearanceBackground,
  AppearanceTheme,
  BodyFont,
  FontSize,
  HeadingFont,
} from '../entities/appearance-options.enum';

const COLOR_PATTERN = /^#[0-9a-f]{6}$/;

/** Campo ausente é ignorado; `null` é recusado (diferente de `@IsOptional()`). */
const IfSent = (): PropertyDecorator =>
  ValidateIf((_object: object, value: unknown) => value !== undefined);

const oneOf = (options: object): { message: string } => ({
  message: `$property deve ser uma destas opções: ${Object.values(options).join(', ')}.`,
});

/** Só os campos enviados mudam. */
export class UpdateAppearanceDto {
  @IfSent()
  @IsEnum(AppearanceTheme, oneOf(AppearanceTheme))
  theme?: AppearanceTheme;

  /** Cor principal da marca (`#rrggbb`). Obrigatória para usar o tema `custom`. */
  @IfSent()
  @Transform(toTrimmedLowercase)
  @Matches(COLOR_PATTERN, { message: 'A cor principal deve estar no formato #rrggbb.' })
  primaryColor?: string;

  /** Cor de apoio (`#rrggbb`). `null` remove. */
  @IsOptional()
  @Transform(toTrimmedLowercase)
  @Matches(COLOR_PATTERN, { message: 'A cor de apoio deve estar no formato #rrggbb.' })
  accentColor?: string | null;

  @IfSent()
  @IsEnum(AppearanceBackground, oneOf(AppearanceBackground))
  background?: AppearanceBackground;

  @IfSent()
  @IsEnum(HeadingFont, oneOf(HeadingFont))
  headingFont?: HeadingFont;

  @IfSent()
  @IsEnum(BodyFont, oneOf(BodyFont))
  bodyFont?: BodyFont;

  @IfSent()
  @IsEnum(FontSize, oneOf(FontSize))
  fontSize?: FontSize;
}
