import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OptionalPeriodQueryDto, PeriodQueryDto } from './period-query.dto';

async function errorsOf<T extends object>(cls: new () => T, query: object): Promise<string[]> {
  const errors = await validate(plainToInstance(cls, query));
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}

describe('PeriodQueryDto', () => {
  it('aceita um período válido, inclusive de um dia só', async () => {
    expect(await errorsOf(PeriodQueryDto, { from: '2026-11-01', to: '2026-11-30' })).toEqual([]);
    expect(await errorsOf(PeriodQueryDto, { from: '2026-11-30', to: '2026-11-30' })).toEqual([]);
  });

  it('exige as duas datas', async () => {
    const errors = await errorsOf(PeriodQueryDto, {});

    expect(errors).toContain('Informe a data inicial (from) no formato AAAA-MM-DD.');
    expect(errors).toContain('Informe a data final (to) no formato AAAA-MM-DD.');
  });

  it('recusa formato e datas inexistentes', async () => {
    expect(await errorsOf(PeriodQueryDto, { from: '01/11/2026', to: '2026-11-30' })).toContain(
      'Informe a data inicial (from) no formato AAAA-MM-DD.',
    );
    expect(await errorsOf(PeriodQueryDto, { from: '2026-11-01', to: '2026-02-30' })).toContain(
      'A data final (to) é inválida.',
    );
  });

  it('recusa data final anterior à inicial', async () => {
    expect(await errorsOf(PeriodQueryDto, { from: '2026-11-30', to: '2026-11-01' })).toEqual([
      'A data final (to) não pode ser anterior à data inicial (from).',
    ]);
  });

  it('aceita até 366 dias e recusa períodos maiores', async () => {
    expect(await errorsOf(PeriodQueryDto, { from: '2024-01-01', to: '2024-12-31' })).toEqual([]);
    expect(await errorsOf(PeriodQueryDto, { from: '2024-01-01', to: '2025-01-01' })).toEqual([
      'O período pode ter no máximo 366 dias.',
    ]);
  });
});

describe('OptionalPeriodQueryDto', () => {
  it('aceita a consulta sem período', async () => {
    expect(await errorsOf(OptionalPeriodQueryDto, {})).toEqual([]);
  });

  it('exige a outra data quando só uma é informada', async () => {
    expect(await errorsOf(OptionalPeriodQueryDto, { from: '2026-11-01' })).toContain(
      'Informe a data final (to) no formato AAAA-MM-DD.',
    );
    expect(await errorsOf(OptionalPeriodQueryDto, { to: '2026-11-30' })).toContain(
      'Informe a data inicial (from) no formato AAAA-MM-DD.',
    );
  });

  it('aplica as mesmas regras de período quando as duas datas vêm', async () => {
    expect(
      await errorsOf(OptionalPeriodQueryDto, { from: '2026-11-30', to: '2026-11-01' }),
    ).toEqual(['A data final (to) não pode ser anterior à data inicial (from).']);
  });
});
