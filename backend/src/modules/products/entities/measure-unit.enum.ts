/** Como o produto é vendido e estocado. */
export enum MeasureUnit {
  /** Por unidade: preço, custo e estoque por unidade, sempre em quantidades inteiras. */
  Unit = 'unit',
  /** Por peso: preço e custo por kg, estoque e vendas em kg com até 3 casas (gramas). */
  Kg = 'kg',
}
