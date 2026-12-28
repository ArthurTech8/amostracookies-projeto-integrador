import { ConflictException } from '@nestjs/common';
import { QueryFailedError, type Repository } from 'typeorm';
import { BaseUnit } from './entities/base-unit.enum';
import { EXPENSE_ITEM_UNIQUE_INDEX, ExpenseItem } from './entities/expense-item.entity';
import { expenseItemKey, ExpenseItemsService } from './expense-items.service';

describe('ExpenseItemsService', () => {
  const repository = {
    findOne: jest.fn<Promise<ExpenseItem | null>, [object]>(),
    create: jest.fn((data: object) => Object.assign(new ExpenseItem(), data)),
    save: jest.fn((item: ExpenseItem) => Promise.resolve(item)),
  };
  const service = new ExpenseItemsService(repository as unknown as Repository<ExpenseItem>);
  const dto = { name: 'Açúcar Refinado', baseUnit: BaseUnit.Gram };

  beforeEach(() => jest.clearAllMocks());

  it('a chave ignora acentos, maiúsculas e espaços', () => {
    for (const name of ['açúcar refinado', 'ACUCAR  REFINADO', ' Açucarrefinado ']) {
      expect(expenseItemKey(name)).toBe('acucarrefinado');
    }
    expect(expenseItemKey('Açúcar mascavo')).not.toBe('acucarrefinado');
  });

  it('procura o repetido só na empresa do token e devolve 409 com o nome existente', async () => {
    repository.findOne.mockResolvedValue(
      Object.assign(new ExpenseItem(), { name: 'acucar refinado' }),
    );

    await expect(service.create('company-a', dto)).rejects.toThrow(
      new ConflictException('O item "acucar refinado" já está cadastrado.'),
    );
    expect(repository.findOne).toHaveBeenCalledWith({
      where: { companyId: 'company-a', nameKey: 'acucarrefinado' },
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('dois cadastros iguais ao mesmo tempo também devolvem 409', async () => {
    repository.findOne.mockResolvedValue(null);
    repository.save.mockRejectedValueOnce(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate key'), {
          code: '23505',
          constraint: EXPENSE_ITEM_UNIQUE_INDEX,
        }),
      ),
    );

    await expect(service.create('company-a', dto)).rejects.toThrow(ConflictException);
  });
});
