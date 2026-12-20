import { BarcodeType } from '../products/entities/barcode-type.enum';

/**
 * Codifica um código de barras em módulos: `1` = barra, `0` = espaço, cada um com 1 módulo de largura.
 * Serve para a impressora virtual desenhar exatamente as barras que a impressora térmica imprime
 * (a impressora gera as barras a partir do ZPL; a tela, a partir destes módulos).
 */

/** Conjuntos de codificação do EAN (padrão GS1): L e G à esquerda, R à direita. */
const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const EAN_G = [
  '0100111',
  '0110011',
  '0011011',
  '0100001',
  '0011101',
  '0111001',
  '0000101',
  '0010001',
  '0001001',
  '0010111',
];
const EAN_R = [
  '1110010',
  '1100110',
  '1101100',
  '1000010',
  '1011100',
  '1001110',
  '1010000',
  '1000100',
  '1001000',
  '1110100',
];
/** No EAN-13, o primeiro dígito não é desenhado: ele define a paridade (L ou G) dos 6 seguintes. */
const EAN13_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];
const EAN_GUARD = '101';
const EAN_CENTER = '01010';

/**
 * Code 128: largura de barra, espaço, barra, espaço, barra, espaço de cada símbolo (valores 0 a 105)
 * e o símbolo de parada (106), que tem uma barra a mais.
 */
export const CODE128_WIDTHS = [
  '212222',
  '222122',
  '222221',
  '121223',
  '121322',
  '131222',
  '122213',
  '122312',
  '132212',
  '221213',
  '221312',
  '231212',
  '112232',
  '122132',
  '122231',
  '113222',
  '123122',
  '123221',
  '223211',
  '221132',
  '221231',
  '213212',
  '223112',
  '312131',
  '311222',
  '321122',
  '321221',
  '312212',
  '322112',
  '322211',
  '212123',
  '212321',
  '232121',
  '111323',
  '131123',
  '131321',
  '112313',
  '132113',
  '132311',
  '211313',
  '231113',
  '231311',
  '112133',
  '112331',
  '132131',
  '113123',
  '113321',
  '133121',
  '313121',
  '211331',
  '231131',
  '213113',
  '213311',
  '213131',
  '311123',
  '311321',
  '331121',
  '312113',
  '312311',
  '332111',
  '314111',
  '221411',
  '431111',
  '111224',
  '111422',
  '121124',
  '121421',
  '141122',
  '141221',
  '112214',
  '112412',
  '122114',
  '122411',
  '142112',
  '142211',
  '241211',
  '221114',
  '413111',
  '241112',
  '134111',
  '111242',
  '121142',
  '121241',
  '114212',
  '124112',
  '124211',
  '411212',
  '421112',
  '421211',
  '212141',
  '214121',
  '412121',
  '111143',
  '111341',
  '131141',
  '114113',
  '114311',
  '411113',
  '411311',
  '113141',
  '114131',
  '311141',
  '411131',
  '211412',
  '211214',
  '211232',
  '2331112',
];
const CODE128_START_B = 104;
const CODE128_STOP = 106;

/** Margem branca mínima, em módulos, de cada lado das barras, para o leitor achar o código. */
export const QUIET_ZONE: Record<BarcodeType, { left: number; right: number }> = {
  [BarcodeType.Ean13]: { left: 11, right: 7 },
  [BarcodeType.Ean8]: { left: 7, right: 7 },
  [BarcodeType.Code128]: { left: 10, right: 10 },
};

function digitsOf(code: string): number[] {
  return [...code].map(Number);
}

function eanDigit(table: string[], digit: number): string {
  const pattern = table.at(digit);
  if (pattern === undefined) throw new RangeError(`Dígito inválido no código EAN: ${digit}.`);
  return pattern;
}

/** EAN-13 completo (13 dígitos, com verificador) em 95 módulos. */
export function encodeEan13(code: string): string {
  if (!/^\d{13}$/.test(code)) throw new RangeError('O EAN-13 deve ter 13 dígitos.');
  const [first, ...rest] = digitsOf(code);
  const parity = eanDigit(EAN13_PARITY, first);
  const left = rest
    .slice(0, 6)
    .map((digit, i) => eanDigit(parity[i] === 'L' ? EAN_L : EAN_G, digit))
    .join('');
  const right = rest
    .slice(6)
    .map((digit) => eanDigit(EAN_R, digit))
    .join('');
  return `${EAN_GUARD}${left}${EAN_CENTER}${right}${EAN_GUARD}`;
}

/** EAN-8 completo (8 dígitos, com verificador) em 67 módulos. */
export function encodeEan8(code: string): string {
  if (!/^\d{8}$/.test(code)) throw new RangeError('O EAN-8 deve ter 8 dígitos.');
  const digits = digitsOf(code);
  const left = digits
    .slice(0, 4)
    .map((digit) => eanDigit(EAN_L, digit))
    .join('');
  const right = digits
    .slice(4)
    .map((digit) => eanDigit(EAN_R, digit))
    .join('');
  return `${EAN_GUARD}${left}${EAN_CENTER}${right}${EAN_GUARD}`;
}

function code128Symbol(value: number): string {
  const widths = CODE128_WIDTHS.at(value);
  if (widths === undefined) throw new RangeError(`Símbolo de Code 128 inválido: ${value}.`);
  return [...widths].map((width, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(width))).join('');
}

/**
 * Code 128 no conjunto B (ASCII 32 a 126), como a impressora imprime com `^BC` sem modo:
 * início B + dados + verificador (módulo 103) + parada.
 */
export function encodeCode128(data: string): string {
  const values = [...data].map((char) => {
    const code = char.charCodeAt(0);
    if (code < 32 || code > 126) {
      throw new RangeError('O Code 128 só aceita caracteres ASCII imprimíveis.');
    }
    return code - 32;
  });
  const checksum = values.reduce((sum, value, i) => sum + value * (i + 1), CODE128_START_B) % 103;
  return [CODE128_START_B, ...values, checksum, CODE128_STOP].map(code128Symbol).join('');
}

/** Módulos do código conforme a simbologia gravada no produto. */
export function barcodeModules(code: string, type: BarcodeType): string {
  switch (type) {
    case BarcodeType.Ean13:
      return encodeEan13(code);
    case BarcodeType.Ean8:
      return encodeEan8(code);
    case BarcodeType.Code128:
      return encodeCode128(code);
  }
}
