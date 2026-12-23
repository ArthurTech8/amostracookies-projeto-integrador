/**
 * Opções do visual. Ficam como texto no banco (e não como enum do PostgreSQL)
 * para que um tema ou uma fonte nova não precise de migration.
 */
export enum AppearanceTheme {
  Sweet = 'sweet',
  Blueberry = 'blueberry',
  Pistachio = 'pistachio',
  Chocolate = 'chocolate',
  Grape = 'grape',
  EasyReading = 'easy_reading',
  /** Tema da empresa, montado com as cores e fontes escolhidas pelo administrador. */
  Custom = 'custom',
}

export enum AppearanceBackground {
  White = 'white',
  /** Tom claro da cor principal. */
  Tinted = 'tinted',
  Cream = 'cream',
}

export enum HeadingFont {
  PlayfairDisplay = 'playfair_display',
  Lora = 'lora',
  DmSans = 'dm_sans',
}

export enum BodyFont {
  DmSans = 'dm_sans',
  Lora = 'lora',
}

export enum FontSize {
  Normal = 'normal',
  /** +15% */
  Large = 'large',
  /** +30% */
  ExtraLarge = 'extra_large',
}

export enum AppearanceImageType {
  Logo = 'logo',
  Cover = 'cover',
}
