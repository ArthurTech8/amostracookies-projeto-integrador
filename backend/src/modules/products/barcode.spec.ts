import {
  buildInternalEan13,
  gs1CheckDigit,
  hasValidGs1CheckDigit,
  internalEan13Sequence,
  parseBarcode,
} from './barcode';
import { BarcodeType } from './entities/barcode-type.enum';

describe('código de barras', () => {
  describe('dígito verificador GS1', () => {
    it.each([
      ['789100031550', 7], // EAN-13
      ['400638133393', 1], // EAN-13 (exemplo clássico da GS1)
      ['9638507', 4], // EAN-8
      ['03600029145', 2], // UPC-A
      ['200000000001', 5], // EAN-13 interno
    ])('calcula o verificador de %s', (body, digit) => {
      expect(gs1CheckDigit(body)).toBe(digit);
    });

    it('confere o código completo', () => {
      expect(hasValidGs1CheckDigit('7891000315507')).toBe(true);
      expect(hasValidGs1CheckDigit('7891000315508')).toBe(false);
      expect(hasValidGs1CheckDigit('78910003155A7')).toBe(false);
    });
  });

  describe('parseBarcode', () => {
    it.each([
      ['7891000315507', '7891000315507', BarcodeType.Ean13],
      ['96385074', '96385074', BarcodeType.Ean8],
      ['036000291452', '0036000291452', BarcodeType.Ean13], // UPC-A vira EAN-13
      ['  7891000315507 ', '7891000315507', BarcodeType.Ean13], // espaços das pontas
      ['CX-0001/A', 'CX-0001/A', BarcodeType.Code128],
      ['12345', '12345', BarcodeType.Code128], // numérico de outro tamanho
    ])('aceita %j como %s (%s)', (raw, value, type) => {
      expect(parseBarcode(raw)).toEqual({ ok: true, barcode: { value, type } });
    });

    it('recusa EAN-13 com dígito verificador errado, explicando o motivo', () => {
      expect(parseBarcode('7891000315508')).toEqual({
        ok: false,
        error:
          'Código EAN-13 inválido: o dígito verificador não confere. Leia ou digite o código novamente.',
      });
    });

    it('recusa EAN-8 e UPC-A com dígito verificador errado', () => {
      expect(parseBarcode('96385075').ok).toBe(false);
      expect(parseBarcode('036000291453').ok).toBe(false);
    });

    it('recusa Code 128 com acento, espaço interno ou longo demais', () => {
      expect(parseBarcode('CAFÉ-01').ok).toBe(false);
      expect(parseBarcode('CX 01').ok).toBe(false);
      expect(parseBarcode('A'.repeat(49))).toEqual({
        ok: false,
        error: 'O código de barras deve ter no máximo 48 caracteres.',
      });
      expect(parseBarcode('A'.repeat(48)).ok).toBe(true);
    });

    it('recusa código vazio', () => {
      expect(parseBarcode('   ')).toEqual({ ok: false, error: 'Informe o código de barras.' });
    });
  });

  describe('código interno', () => {
    it('monta EAN-13 com prefixo 20, sequência e verificador válidos', () => {
      expect(buildInternalEan13(1)).toBe('2000000000015');
      expect(buildInternalEan13(2)).toBe('2000000000022');
      for (const sequence of [3, 99, 12_345, 9_999_999_999]) {
        const code = buildInternalEan13(sequence);
        expect(code).toHaveLength(13);
        expect(code.startsWith('20')).toBe(true);
        expect(parseBarcode(code)).toEqual({
          ok: true,
          barcode: { value: code, type: BarcodeType.Ean13 },
        });
      }
    });

    it('recusa sequência fora do intervalo', () => {
      expect(() => buildInternalEan13(0)).toThrow(RangeError);
      expect(() => buildInternalEan13(10_000_000_000)).toThrow(RangeError);
    });

    it('lê a sequência de volta do código gerado', () => {
      expect(internalEan13Sequence(buildInternalEan13(12_345))).toBe(12_345);
      expect(internalEan13Sequence('7891000315507')).toBe(0);
      expect(internalEan13Sequence('')).toBe(0);
    });
  });
});
