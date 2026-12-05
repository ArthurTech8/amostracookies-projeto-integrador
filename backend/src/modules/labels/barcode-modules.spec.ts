import { BarcodeType } from '../products/entities/barcode-type.enum';
import {
  barcodeModules,
  CODE128_WIDTHS,
  encodeCode128,
  encodeEan13,
  encodeEan8,
} from './barcode-modules';

/**
 * Larguras do conjunto L do EAN (espaço, barra, espaço, barra), como publicadas pela GS1.
 * Os conjuntos R e G derivam do L: R é o inverso (barra vira espaço) e G é o R de trás para frente.
 * Montar o esperado a partir daqui confere as tabelas do código sem copiá-las.
 */
const L_WIDTHS = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'];
const PARITY = [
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

function l(digit: string): string {
  return [...(L_WIDTHS.at(Number(digit)) ?? '')]
    .map((width, i) => (i % 2 === 0 ? '0' : '1').repeat(Number(width)))
    .join('');
}
function r(digit: string): string {
  return [...l(digit)].map((bit) => (bit === '1' ? '0' : '1')).join('');
}
function g(digit: string): string {
  return [...r(digit)].reverse().join('');
}

function expectedEan13(code: string): string {
  const parity = PARITY.at(Number(code[0])) ?? '';
  const left = [...code.slice(1, 7)].map((d, i) => (parity[i] === 'L' ? l(d) : g(d))).join('');
  const right = [...code.slice(7)].map(r).join('');
  return `101${left}01010${right}101`;
}

/** Lê os módulos de volta em símbolos do Code 128 (barra e espaço alternados). */
function decodeCode128(modules: string): number[] {
  const runs = modules.match(/1+|0+/g)?.map((run) => String(run.length)) ?? [];
  const symbols: number[] = [];
  for (let i = 0; i < runs.length; i += 6) {
    const widths = runs.slice(i, i + 6).join('');
    const stop = runs.slice(i, i + 7).join('');
    if (stop === CODE128_WIDTHS.at(106)) {
      symbols.push(106);
      break;
    }
    symbols.push(CODE128_WIDTHS.indexOf(widths));
  }
  return symbols;
}

describe('codificação das barras', () => {
  describe('EAN-13', () => {
    it.each(['7891000315507', '2000000000015', '4006381333931', '0036000291452'])(
      'codifica %s em 95 módulos conforme as tabelas GS1',
      (code) => {
        const modules = encodeEan13(code);
        expect(modules).toHaveLength(95);
        expect(modules).toBe(expectedEan13(code));
      },
    );

    it('recusa o que não tem 13 dígitos', () => {
      expect(() => encodeEan13('789100031550')).toThrow(RangeError);
    });
  });

  describe('EAN-8', () => {
    it('codifica em 67 módulos: 4 dígitos L, separador, 4 dígitos R', () => {
      const modules = encodeEan8('96385074');
      expect(modules).toHaveLength(67);
      expect(modules).toBe(
        `101${[...'9638'].map(l).join('')}01010${[...'5074'].map(r).join('')}101`,
      );
    });
  });

  describe('Code 128', () => {
    it('cada símbolo tem 11 módulos, barras somando número par, e nenhum se repete', () => {
      const symbols = CODE128_WIDTHS.slice(0, 106);
      expect(symbols).toHaveLength(106);
      expect(new Set(symbols).size).toBe(106);
      for (const widths of symbols) {
        const numbers = [...widths].map(Number);
        expect(numbers.reduce((a, b) => a + b, 0)).toBe(11);
        expect((numbers[0] + numbers[2] + numbers[4]) % 2).toBe(0);
      }
      expect(CODE128_WIDTHS.at(106)).toBe('2331112');
    });

    it('codifica início B, dados, verificador (módulo 103) e parada', () => {
      const modules = encodeCode128('CX-01');
      // C=35, X=56, -=13, 0=16, 1=17; verificador = (104 + 35 + 112 + 39 + 64 + 85) % 103 = 27.
      expect(decodeCode128(modules)).toEqual([104, 35, 56, 13, 16, 17, 27, 106]);
      expect(modules).toHaveLength(11 * 7 + 13);
    });

    it('aceita os símbolos que são comandos no ZPL (^, ~, >, _)', () => {
      expect(decodeCode128(encodeCode128('^~>_')).slice(1, 5)).toEqual([62, 94, 30, 63]);
    });

    it('recusa caracteres fora do ASCII imprimível', () => {
      expect(() => encodeCode128('CAFÉ')).toThrow(RangeError);
    });
  });

  it('escolhe a codificação pela simbologia do produto', () => {
    expect(barcodeModules('7891000315507', BarcodeType.Ean13)).toHaveLength(95);
    expect(barcodeModules('96385074', BarcodeType.Ean8)).toHaveLength(67);
    expect(barcodeModules('CX-01', BarcodeType.Code128)).toHaveLength(90);
  });
});
