import { BadRequestException } from '@nestjs/common';
import { MeasureUnit } from './entities/measure-unit.enum';

/** Produto por unidade só aceita quantidade inteira; por kg, aceita gramas (o DTO limita a 3 casas). */
export function requireValidQuantity(quantity: number, unit: MeasureUnit, label: string): void {
  if (unit === MeasureUnit.Unit && !Number.isInteger(quantity)) {
    throw new BadRequestException(
      `${label} deve ser um número inteiro para produto vendido por unidade.`,
    );
  }
}
