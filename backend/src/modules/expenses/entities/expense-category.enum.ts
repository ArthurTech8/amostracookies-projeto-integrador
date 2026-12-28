/** Categorias de despesa aceitas. */
export enum ExpenseCategory {
  FixedBills = 'fixed_bills',
  Ingredients = 'ingredients',
  Packaging = 'packaging',
  Transport = 'transport',
  Maintenance = 'maintenance',
  Other = 'other',
}

/** Categorias em que a despesa é a compra de um item cadastrado, e não uma descrição livre. */
export function isItemCategory(category: ExpenseCategory): boolean {
  return category === ExpenseCategory.Ingredients || category === ExpenseCategory.Packaging;
}
