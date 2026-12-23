import {
  AppearanceBackground,
  AppearanceTheme,
  BodyFont,
  FontSize,
  HeadingFont,
} from './entities/appearance-options.enum';
import type { CompanyAppearance } from './entities/company-appearance.entity';

/** Visual da empresa devolvido no login, em `/auth/me` e ao salvar. Nunca traz os bytes das imagens. */
export interface AppearanceResponse {
  theme: AppearanceTheme;
  primaryColor: string | null;
  accentColor: string | null;
  background: AppearanceBackground;
  headingFont: HeadingFont;
  bodyFont: BodyFont;
  fontSize: FontSize;
  /** Data do último envio; `null` quando não há imagem. Buscar em `/appearance/images/:type`. */
  logoUpdatedAt: Date | null;
  coverUpdatedAt: Date | null;
}

export function toAppearanceResponse(
  appearance: CompanyAppearance | null | undefined,
): AppearanceResponse {
  return {
    theme: appearance?.theme ?? AppearanceTheme.Sweet,
    primaryColor: appearance?.primaryColor ?? null,
    accentColor: appearance?.accentColor ?? null,
    background: appearance?.background ?? AppearanceBackground.White,
    headingFont: appearance?.headingFont ?? HeadingFont.PlayfairDisplay,
    bodyFont: appearance?.bodyFont ?? BodyFont.DmSans,
    fontSize: appearance?.fontSize ?? FontSize.Normal,
    logoUpdatedAt: appearance?.logoUpdatedAt ?? null,
    coverUpdatedAt: appearance?.coverUpdatedAt ?? null,
  };
}
