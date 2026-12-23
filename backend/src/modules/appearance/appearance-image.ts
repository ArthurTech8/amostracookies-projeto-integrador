import { AppearanceImageType } from './entities/appearance-options.enum';

const KB = 1024;

export const MAX_IMAGE_BYTES: Record<AppearanceImageType, number> = {
  [AppearanceImageType.Logo]: 500 * KB,
  [AppearanceImageType.Cover]: 800 * KB,
};

/** Maior limite entre os tipos: o upload é cortado aqui, antes de carregar o resto na memória. */
export const MAX_UPLOAD_BYTES = Math.max(...Object.values(MAX_IMAGE_BYTES));

export const INVALID_IMAGE = 'Envie uma imagem PNG, JPG ou WebP.';

export function imageTooLargeMessage(type: AppearanceImageType): string {
  const label = type === AppearanceImageType.Logo ? 'A logo' : 'A foto de capa';
  return `${label} deve ter no máximo ${MAX_IMAGE_BYTES[type] / KB} KB.`;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

/**
 * Descobre o tipo pelo conteúdo, ignorando o nome e o Content-Type enviados.
 * SVG fica de fora de propósito: ele pode carregar scripts.
 */
export function detectImageMimeType(content: Buffer): string | null {
  if (content.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (content.subarray(0, 3).equals(JPEG_SIGNATURE)) return 'image/jpeg';
  if (content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}
