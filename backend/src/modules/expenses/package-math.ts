import { BaseUnit } from './entities/base-unit.enum';
import { PackageUnit } from './entities/package-unit.enum';

/** Unidade em que a quantidade total e o custo são mostrados. */
export type QuantityUnit = PackageUnit.Kilogram | PackageUnit.Liter | PackageUnit.Unit;

interface UnitInfo {
  baseUnit: BaseUnit;
  quantityUnit: QuantityUnit;
  /** Quantas destas unidades formam uma `quantityUnit` (ex.: 1000 g = 1 kg). */
  perQuantityUnit: number;
}

const UNITS: Record<PackageUnit, UnitInfo> = {
  [PackageUnit.Kilogram]: {
    baseUnit: BaseUnit.Gram,
    quantityUnit: PackageUnit.Kilogram,
    perQuantityUnit: 1,
  },
  [PackageUnit.Gram]: {
    baseUnit: BaseUnit.Gram,
    quantityUnit: PackageUnit.Kilogram,
    perQuantityUnit: 1000,
  },
  [PackageUnit.Liter]: {
    baseUnit: BaseUnit.Milliliter,
    quantityUnit: PackageUnit.Liter,
    perQuantityUnit: 1,
  },
  [PackageUnit.Milliliter]: {
    baseUnit: BaseUnit.Milliliter,
    quantityUnit: PackageUnit.Liter,
    perQuantityUnit: 1000,
  },
  [PackageUnit.Unit]: {
    baseUnit: BaseUnit.Unit,
    quantityUnit: PackageUnit.Unit,
    perQuantityUnit: 1,
  },
};

/** kg e g servem para itens em g; L e ml, para itens em ml; un, só para itens em un. */
export function isCompatibleUnit(unit: PackageUnit, baseUnit: BaseUnit): boolean {
  return UNITS[unit].baseUnit === baseUnit;
}

/** Total da compra em reais: pacotes × valor por pacote, somado em centavos inteiros. */
export function packageTotal(count: number, price: number): number {
  return (count * Math.round(price * 100)) / 100;
}

export interface PackageSummary {
  /** Quantidade comprada, em kg, L ou un. */
  totalQuantity: number;
  quantityUnit: QuantityUnit;
  /** Custo em reais por kg, L ou un, com até 4 casas (embalagens podem custar menos de um centavo). */
  unitCost: number;
}

/** Quantidade total e custo por kg, L ou un. As contas usam inteiros, sem sobras de ponto flutuante. */
export function summarizePackages(
  count: number,
  size: number,
  unit: PackageUnit,
  price: number,
): PackageSummary {
  const { quantityUnit, perQuantityUnit } = UNITS[unit];
  // Tamanho com 3 casas: milésimos da unidade informada.
  const sizeThousandths = Math.round(size * 1000);
  const divisor = BigInt(sizeThousandths);
  // O número de pacotes se cancela: custo = valor do pacote ÷ tamanho do pacote.
  const costScaled = BigInt(Math.round(price * 100)) * 100n * 1000n * BigInt(perQuantityUnit);
  const unitCostTenThousandths = (costScaled * 2n + divisor) / (divisor * 2n);
  return {
    totalQuantity: (count * sizeThousandths) / (1000 * perQuantityUnit),
    quantityUnit,
    unitCost: Number(unitCostTenThousandths) / 10_000,
  };
}
