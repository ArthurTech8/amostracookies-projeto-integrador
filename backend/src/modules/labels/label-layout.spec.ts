import { BarcodeType } from '../products/entities/barcode-type.enum';
import {
  formatPrice,
  LABEL_HEIGHT_DOTS,
  LABEL_WIDTH_DOTS,
  LabelLayoutError,
  labelToZpl,
  layoutLabel,
  NAME_LINE_CHARS,
  wrapName,
  zplField,
} from './label-layout';

const cupcake = {
  name: 'Cupcake de chocolate',
  price: 8,
  barcode: '2000000000015',
  barcodeType: BarcodeType.Ean13,
};

describe('etiqueta 50 × 30 mm a 300 dpi', () => {
  it('tem 591 × 354 pontos', () => {
    expect(LABEL_WIDTH_DOTS).toBe(591);
    expect(LABEL_HEIGHT_DOTS).toBe(354);
  });

  describe('formatPrice', () => {
    it.each([
      [8, 'R$ 8,00'],
      [2.5, 'R$ 2,50'],
      [1234.5, 'R$ 1.234,50'],
      [0.1 + 0.2, 'R$ 0,30'],
      [1_000_000, 'R$ 1.000.000,00'],
    ])('%p vira %s', (price, text) => {
      expect(formatPrice(price)).toBe(text);
    });
  });

  describe('wrapName', () => {
    it('nome curto fica em uma linha', () => {
      expect(wrapName('Brigadeiro')).toEqual(['Brigadeiro']);
    });

    it('quebra entre palavras em até 2 linhas', () => {
      expect(wrapName('Bolo de pote de ninho com morango e nutella')).toEqual([
        'Bolo de pote de ninho com',
        'morango e nutella',
      ]);
    });

    it('corta com reticências o que passa de 2 linhas', () => {
      const lines = wrapName(
        'Torta de limão siciliano com merengue maçaricado e raspas de chocolate branco',
      );
      expect(lines).toHaveLength(2);
      expect(lines[1].endsWith('...')).toBe(true);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(NAME_LINE_CHARS);
    });

    it('quebra no meio uma palavra maior que a linha', () => {
      const lines = wrapName('A'.repeat(40));
      expect(lines).toEqual(['A'.repeat(28), 'A'.repeat(12)]);
    });
  });

  describe('layoutLabel', () => {
    it('centraliza o EAN-13 com barras de 4 pontos (0,34 mm)', () => {
      const { texts, barcode } = layoutLabel(cupcake);

      expect(texts.map((t) => t.text)).toEqual(['Cupcake de chocolate', 'R$ 8,00']);
      expect(barcode).toMatchObject({
        moduleWidth: 4,
        left: 106,
        type: BarcodeType.Ean13,
        value: '2000000000015',
      });
      expect(barcode.modules).toHaveLength(95);
      // Margem branca de 11 módulos à esquerda e 7 à direita dentro da etiqueta.
      expect(barcode.left).toBeGreaterThanOrEqual(11 * 4);
      expect(barcode.left + 95 * 4 + 7 * 4).toBeLessThanOrEqual(LABEL_WIDTH_DOTS);
    });

    it('cabe tudo na altura da etiqueta', () => {
      const { barcode } = layoutLabel(cupcake);
      // 34 pontos para o número impresso embaixo das barras.
      expect(barcode.top + barcode.height + 34).toBeLessThanOrEqual(LABEL_HEIGHT_DOTS);
    });

    it('afina as barras do Code 128 para caber, até 21 caracteres', () => {
      const short = layoutLabel({ ...cupcake, barcode: 'CX-01', barcodeType: BarcodeType.Code128 });
      expect(short.barcode.moduleWidth).toBe(4);

      const long = layoutLabel({
        ...cupcake,
        barcode: 'F'.repeat(21),
        barcodeType: BarcodeType.Code128,
      });
      expect(long.barcode.moduleWidth).toBe(2);
    });

    it('recusa Code 128 que não cabe na etiqueta', () => {
      expect(() =>
        layoutLabel({ ...cupcake, barcode: 'F'.repeat(22), barcodeType: BarcodeType.Code128 }),
      ).toThrow(LabelLayoutError);
    });
  });

  describe('ZPL', () => {
    it('escapa os caracteres de comando da impressora', () => {
      expect(zplField('Pão ^de~ queijo_mineiro')).toBe('Pão _5Ede_7E queijo_5Fmineiro');
      expect(zplField('linha\nquebrada')).toBe('linha quebrada');
    });

    it('monta a etiqueta com tamanho, UTF-8, textos, EAN-13 e quantidade', () => {
      const zpl = labelToZpl(layoutLabel(cupcake), 3);

      expect(zpl.split('\n')).toEqual([
        '^XA',
        '^CI28',
        '^PW591',
        '^LL354',
        '^LH0,0',
        '^FO24,20^A0N,30,30^FH_^FDCupcake de chocolate^FS',
        '^FO24,92^A0N,40,40^FH_^FDR$ 8,00^FS',
        '^FO106,150^BY4^BEN,120,Y,N^FD200000000001^FS',
        '^PQ3',
        '^XZ',
      ]);
    });

    it('EAN-8 envia 7 dígitos e a impressora calcula o verificador', () => {
      const zpl = labelToZpl(
        layoutLabel({ ...cupcake, barcode: '96385074', barcodeType: BarcodeType.Ean8 }),
        1,
      );
      expect(zpl).toContain('^B8N,120,Y,N^FD9638507^FS');
    });

    it('Code 128 escapa o > e os comandos do ZPL', () => {
      const zpl = labelToZpl(
        layoutLabel({ ...cupcake, barcode: 'A>B^C', barcodeType: BarcodeType.Code128 }),
        1,
      );
      expect(zpl).toContain('^BCN,120,Y,N,N^FH_^FDA><B_5EC^FS');
    });
  });
});
