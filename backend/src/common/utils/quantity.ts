/** Casas decimais das quantidades (gramas, quando o produto é vendido por kg). */
export const QUANTITY_DECIMALS = 3;

/** Arredonda para 3 casas, para somar quantidades sem sobras de ponto flutuante. */
export function roundQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Valor da linha (preço × quantidade) em centavos inteiros, arredondado como o `ROUND` do PostgreSQL. */
export function lineTotalCents(price: number, quantity: number): number {
  return Math.round((Math.round(price * 100) * Math.round(quantity * 1000)) / 1000);
}
