import { lineTotalCents, roundQuantity } from './quantity';

describe('quantity', () => {
  it('calcula o valor de um item vendido por peso', () => {
    expect(lineTotalCents(25, 1.35)).toBe(3375);
  });

  it('arredonda a fração de centavo de cada item', () => {
    expect(lineTotalCents(39.9, 0.333)).toBe(1329);
    expect(lineTotalCents(1, 0.005)).toBe(1);
  });

  it('mantém o valor exato de itens por unidade', () => {
    expect(lineTotalCents(0.1, 3)).toBe(30);
  });

  it('remove sobras de ponto flutuante', () => {
    expect(roundQuantity(0.1 + 0.2)).toBe(0.3);
  });
});
