import { BarcodeType } from './entities/barcode-type.enum';

/** Tamanho máximo do código de barras (Code 128) aceito no cadastro. */
export const BARCODE_MAX_LENGTH = 48;

/**
 * Prefixo dos códigos internos. A GS1 reserva os prefixos 20 a 29 para uso interno da loja
 * (nunca aparecem em produto de fábrica). Os códigos gerados pelo sistema usam sempre o 20.
 */
export const INTERNAL_EAN13_PREFIX = '20';

/** Maior sequência que cabe nos 10 dígitos entre o prefixo e o dígito verificador. */
export const MAX_INTERNAL_SEQUENCE = 9_999_999_999;

/** Code 128 (conjunto B): caracteres ASCII imprimíveis, sem espaço. */
const CODE128_PATTERN = /^[\x21-\x7E]+$/;
const DIGITS_PATTERN = /^\d+$/;

/** Código de barras normalizado e com a simbologia identificada. */
export interface ParsedBarcode {
  value: string;
  type: BarcodeType;
}

export type BarcodeParseResult =
  { ok: true; barcode: ParsedBarcode } | { ok: false; error: string };

/**
 * Dígito verificador GS1 (EAN-13, EAN-8, UPC-A): da direita para a esquerda,
 * os dígitos recebem peso 3, 1, 3, 1...; o verificador completa a soma até o próximo múltiplo de 10.
 * @param body os dígitos do código sem o verificador.
 */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const digit = Number(body[body.length - 1 - i]);
    sum += i % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10;
}

/** Confere o dígito verificador de um código GS1 completo (só dígitos). */
export function hasValidGs1CheckDigit(code: string): boolean {
  if (code.length < 2 || !DIGITS_PATTERN.test(code)) return false;
  return gs1CheckDigit(code.slice(0, -1)) === Number(code.slice(-1));
}

/**
 * Identifica e valida um código lido pelo leitor ou digitado:
 * - 8 dígitos: EAN-8, com dígito verificador conferido;
 * - 12 dígitos: UPC-A, conferido e gravado como EAN-13 (com um 0 na frente), que é como o leitor
 *   o envia quando configurado para EAN-13;
 * - 13 dígitos: EAN-13, com dígito verificador conferido;
 * - qualquer outro: Code 128, com caracteres ASCII imprimíveis (sem espaço) e até 48 caracteres.
 */
export function parseBarcode(raw: string): BarcodeParseResult {
  const value = raw.trim();
  if (value.length === 0) return { ok: false, error: 'Informe o código de barras.' };

  if (DIGITS_PATTERN.test(value) && [8, 12, 13].includes(value.length)) {
    const name = value.length === 8 ? 'EAN-8' : value.length === 12 ? 'UPC-A' : 'EAN-13';
    if (!hasValidGs1CheckDigit(value)) {
      return {
        ok: false,
        error: `Código ${name} inválido: o dígito verificador não confere. Leia ou digite o código novamente.`,
      };
    }
    if (value.length === 8) return { ok: true, barcode: { value, type: BarcodeType.Ean8 } };
    const ean13 = value.length === 12 ? `0${value}` : value;
    return { ok: true, barcode: { value: ean13, type: BarcodeType.Ean13 } };
  }

  if (value.length > BARCODE_MAX_LENGTH) {
    return {
      ok: false,
      error: `O código de barras deve ter no máximo ${BARCODE_MAX_LENGTH} caracteres.`,
    };
  }
  if (!CODE128_PATTERN.test(value)) {
    return {
      ok: false,
      error: 'O código de barras só pode ter letras sem acento, números e símbolos, sem espaços.',
    };
  }
  return { ok: true, barcode: { value, type: BarcodeType.Code128 } };
}

/** Monta o EAN-13 interno da sequência informada: `20` + 10 dígitos + verificador. */
export function buildInternalEan13(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > MAX_INTERNAL_SEQUENCE) {
    throw new RangeError(`Sequência de código interno fora do intervalo: ${sequence}.`);
  }
  const body = `${INTERNAL_EAN13_PREFIX}${String(sequence).padStart(10, '0')}`;
  return `${body}${gs1CheckDigit(body)}`;
}

/** Sequência de um EAN-13 interno (`20` + 10 dígitos + verificador); 0 se o código não for interno. */
export function internalEan13Sequence(code: string): number {
  if (code.length !== 13 || !code.startsWith(INTERNAL_EAN13_PREFIX) || !DIGITS_PATTERN.test(code)) {
    return 0;
  }
  return Number(code.slice(INTERNAL_EAN13_PREFIX.length, 12));
}
