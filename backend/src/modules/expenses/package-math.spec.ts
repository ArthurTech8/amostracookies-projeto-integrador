import { BaseUnit } from './entities/base-unit.enum';
import { PackageUnit } from './entities/package-unit.enum';
import { isCompatibleUnit, packageTotal, summarizePackages } from './package-math';

describe('package-math', () => {
  it('4 pacotes de 5 kg a R$ 22,00 = R$ 88,00, 20 kg e R$ 4,40/kg', () => {
    expect(packageTotal(4, 22)).toBe(88);
    expect(summarizePackages(4, 5, PackageUnit.Kilogram, 22)).toEqual({
      totalQuantity: 20,
      quantityUnit: 'kg',
      unitCost: 4.4,
    });
  });

  it('500 g e 0,5 kg pelo mesmo preço dão o mesmo custo por kg', () => {
    const grams = summarizePackages(3, 500, PackageUnit.Gram, 7.35);
    const kilos = summarizePackages(3, 0.5, PackageUnit.Kilogram, 7.35);

    expect(grams).toEqual(kilos);
    expect(grams).toEqual({ totalQuantity: 1.5, quantityUnit: 'kg', unitCost: 14.7 });
  });

  it('calcula volume em L e embalagens de menos de um centavo', () => {
    expect(summarizePackages(12, 395, PackageUnit.Milliliter, 6.1)).toEqual({
      totalQuantity: 4.74,
      quantityUnit: 'l',
      unitCost: 15.443,
    });
    expect(summarizePackages(1, 1000, PackageUnit.Unit, 3.5).unitCost).toBe(0.0035);
  });

  it('não deixa sobra de ponto flutuante no total', () => {
    expect(packageTotal(3, 19.9)).toBe(59.7);
    expect(packageTotal(3, 0.1)).toBe(0.3);
  });

  it('só aceita unidade compatível com a unidade base do item', () => {
    const compatible = (base: BaseUnit) =>
      Object.values(PackageUnit).filter((unit) => isCompatibleUnit(unit, base));

    expect(compatible(BaseUnit.Gram)).toEqual(['kg', 'g']);
    expect(compatible(BaseUnit.Milliliter)).toEqual(['l', 'ml']);
    expect(compatible(BaseUnit.Unit)).toEqual(['un']);
  });
});
