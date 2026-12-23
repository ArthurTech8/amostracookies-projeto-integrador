import { BarcodeType } from '../products/entities/barcode-type.enum';
import { MeasureUnit } from '../products/entities/measure-unit.enum';
import { barcodeModules, QUIET_ZONE } from './barcode-modules';

/**
 * Etiqueta de 50 × 30 mm para impressora térmica de 300 dpi (11,8 pontos por mm).
 * Todas as medidas abaixo estão em pontos da impressora, com a origem no canto superior esquerdo.
 */
export const LABEL_DPI = 300;
export const LABEL_WIDTH_MM = 50;
export const LABEL_HEIGHT_MM = 30;
const DOTS_PER_MM = LABEL_DPI / 25.4;
export const LABEL_WIDTH_DOTS = Math.round(LABEL_WIDTH_MM * DOTS_PER_MM); // 591
export const LABEL_HEIGHT_DOTS = Math.round(LABEL_HEIGHT_MM * DOTS_PER_MM); // 354

const MARGIN = 24;
const NAME_FONT = 30;
const NAME_TOPS = [20, 54];
/** Caracteres por linha do nome: estimativa conservadora para a fonte 0 da impressora com 30 pontos. */
export const NAME_LINE_CHARS = 28;
const PRICE_FONT = 40;
const PRICE_TOP = 92;
const BARCODE_TOP = 150;
const BARCODE_HEIGHT = 120;
/** Largura de cada módulo (barra mais fina): 4 pontos = 0,34 mm; abaixo de 2 o leitor não lê bem. */
const MODULE_WIDTHS = [4, 3, 2];

/** Texto impresso na etiqueta; `top` é o topo da linha. */
export interface LabelText {
  left: number;
  top: number;
  fontHeight: number;
  text: string;
}

/** Código de barras: `modules` traz `1` para barra e `0` para espaço, cada um com `moduleWidth` pontos. */
export interface LabelBarcode {
  left: number;
  top: number;
  height: number;
  moduleWidth: number;
  type: BarcodeType;
  value: string;
  modules: string;
}

export interface LabelLayout {
  texts: LabelText[];
  barcode: LabelBarcode;
}

export interface LabelProduct {
  name: string;
  price: number;
  /** Produto por kg sai com `/kg` depois do preço. */
  measureUnit?: MeasureUnit;
  barcode: string;
  barcodeType: BarcodeType;
}

/** O código não cabe na etiqueta (Code 128 longo demais). */
export class LabelLayoutError extends Error {}

/** Preço em reais no formato brasileiro, sem depender da instalação de idiomas do Node: `R$ 1.234,50`. */
export function formatPrice(price: number): string {
  const cents = Math.round(price * 100);
  const reais = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${reais},${String(cents % 100).padStart(2, '0')}`;
}

/**
 * Quebra o nome em até 2 linhas, sem cortar palavras quando possível.
 * O que não cabe é cortado com reticências (a impressora sobreporia o texto excedente).
 */
export function wrapName(name: string): string[] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= NAME_LINE_CHARS) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
  }
  if (current) lines.push(current);

  const broken = lines.flatMap((line) => {
    // Palavra maior que a linha inteira: quebra no meio.
    const parts: string[] = [];
    for (let i = 0; i < line.length; i += NAME_LINE_CHARS) {
      parts.push(line.slice(i, i + NAME_LINE_CHARS));
    }
    return parts;
  });
  if (broken.length <= NAME_TOPS.length) return broken;

  const kept = broken.slice(0, NAME_TOPS.length);
  const last = kept.at(-1) ?? '';
  kept[kept.length - 1] = `${last.slice(0, NAME_LINE_CHARS - 3).trimEnd()}...`;
  return kept;
}

/** Calcula a posição de cada elemento da etiqueta. É o mesmo layout para o ZPL e para a pré-visualização. */
export function layoutLabel(product: LabelProduct): LabelLayout {
  const texts: LabelText[] = wrapName(product.name).map((line, i) => ({
    left: MARGIN,
    top: NAME_TOPS[i],
    fontHeight: NAME_FONT,
    text: line,
  }));
  texts.push({
    left: MARGIN,
    top: PRICE_TOP,
    fontHeight: PRICE_FONT,
    text: `${formatPrice(product.price)}${product.measureUnit === MeasureUnit.Kg ? '/kg' : ''}`,
  });

  const modules = barcodeModules(product.barcode, product.barcodeType);
  const quiet = QUIET_ZONE[product.barcodeType];
  const totalModules = quiet.left + modules.length + quiet.right;
  const moduleWidth = MODULE_WIDTHS.find((width) => totalModules * width <= LABEL_WIDTH_DOTS);
  if (moduleWidth === undefined) {
    throw new LabelLayoutError(
      `O código de barras ${product.barcode} é longo demais para a etiqueta de ${LABEL_WIDTH_MM} mm. ` +
        'Use um código mais curto no produto.',
    );
  }

  return {
    texts,
    barcode: {
      left: Math.round((LABEL_WIDTH_DOTS - modules.length * moduleWidth) / 2),
      top: BARCODE_TOP,
      height: BARCODE_HEIGHT,
      moduleWidth,
      type: product.barcodeType,
      value: product.barcode,
      modules,
    },
  };
}

/**
 * Texto de campo ZPL seguro: `^` e `~` são comandos da impressora, então vão em hexadecimal
 * (com `^FH_`, `_5E` vira `^`). O próprio `_` também é escapado. Caracteres de controle viram espaço.
 */
export function zplField(text: string): string {
  return [...text]
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127 ? ' ' : char;
    })
    .join('')
    .replace(/_/g, '_5F')
    .replace(/\^/g, '_5E')
    .replace(/~/g, '_7E');
}

function zplBarcode(barcode: LabelBarcode): string {
  const position = `^FO${barcode.left},${barcode.top}^BY${barcode.moduleWidth}`;
  switch (barcode.type) {
    case BarcodeType.Ean13:
      // A impressora calcula o dígito verificador: envia os 12 primeiros.
      return `${position}^BEN,${barcode.height},Y,N^FD${barcode.value.slice(0, 12)}^FS`;
    case BarcodeType.Ean8:
      return `${position}^B8N,${barcode.height},Y,N^FD${barcode.value.slice(0, 7)}^FS`;
    case BarcodeType.Code128:
      // No ^BC, `>` inicia um comando de troca de conjunto; `><` imprime o próprio `>`.
      return `${position}^BCN,${barcode.height},Y,N,N^FH_^FD${zplField(barcode.value.replace(/>/g, '><'))}^FS`;
  }
}

/** ZPL de uma etiqueta, repetida `quantity` vezes pela própria impressora (`^PQ`). */
export function labelToZpl(layout: LabelLayout, quantity: number): string {
  return [
    '^XA',
    '^CI28',
    `^PW${LABEL_WIDTH_DOTS}`,
    `^LL${LABEL_HEIGHT_DOTS}`,
    '^LH0,0',
    ...layout.texts.map(
      (t) =>
        `^FO${t.left},${t.top}^A0N,${t.fontHeight},${t.fontHeight}^FH_^FD${zplField(t.text)}^FS`,
    ),
    zplBarcode(layout.barcode),
    `^PQ${quantity}`,
    '^XZ',
  ].join('\n');
}
