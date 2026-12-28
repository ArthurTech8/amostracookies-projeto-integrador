import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateExpenseDto } from './create-expense.dto';
import { UpdateExpenseDto } from './update-expense.dto';

const VALID = { category: 'other', description: 'Taxa', amount: 10, date: '2026-11-30' };

function errorsOf(body: object, dto: typeof CreateExpenseDto | typeof UpdateExpenseDto) {
  const errors = validateSync(plainToInstance(dto, body) as object);
  return Object.fromEntries(
    errors.map((error) => [error.property, Object.values(error.constraints ?? {})]),
  );
}

describe('CreateExpenseDto', () => {
  it('aceita uma despesa comum', () => {
    expect(errorsOf(VALID, CreateExpenseDto)).toEqual({});
  });

  it('recusa valor zero, descrição só com espaços e categoria vazia', () => {
    const errors = errorsOf(
      { ...VALID, amount: 0, description: '   ', category: '' },
      CreateExpenseDto,
    );

    expect(errors.amount).toEqual(['O valor da despesa deve ser maior que zero.']);
    expect(errors.description).toEqual(['Informe a descrição da despesa.']);
    expect(errors.category[0]).toMatch(/^Selecione a categoria da despesa\./);
  });

  it('recusa pacote com quantidade zero, fracionada, tamanho e valor zerados', () => {
    const errors = errorsOf(
      { packageCount: 0, packageSize: 0, packagePrice: 0, packageUnit: 'lb' },
      UpdateExpenseDto,
    );

    expect(errors).toEqual({
      packageCount: ['A quantidade de pacotes deve ser maior que zero.'],
      packageSize: ['O tamanho do pacote deve ser maior que zero.'],
      packagePrice: ['O valor por pacote deve ser maior que zero.'],
      packageUnit: ['A unidade do pacote deve ser kg, g, l, ml ou un.'],
    });
    expect(errorsOf({ packageCount: 1.5 }, UpdateExpenseDto).packageCount).toEqual([
      'A quantidade de pacotes deve ser um número inteiro.',
    ]);
    expect(errorsOf({ packageSize: 0.395 }, UpdateExpenseDto)).toEqual({});
  });
});
