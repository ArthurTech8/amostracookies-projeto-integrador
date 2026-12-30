import { EnvValidationError, parseDurationToSeconds, validateEnv } from './env.validation';

const VALID = {
  DATABASE_URL: 'postgresql://usuario:senha@host:5432/banco',
  DB_SSL: 'true',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica valores padrão', () => {
    expect(validateEnv(VALID)).toMatchObject({
      DB_SSL: true,
      JWT_EXPIRES_IN_SECONDS: 8 * 3600,
      PORT: 3000,
      CORS_ORIGINS: ['http://localhost:5173'],
      BCRYPT_COST: 10,
    });
  });

  it('lista todos os erros de uma vez', () => {
    expect(() => validateEnv({ JWT_SECRET: 'curto', DB_SSL: 'sim' })).toThrow(EnvValidationError);
  });

  it('aceita BCRYPT_COST configurado', () => {
    expect(validateEnv({ ...VALID, BCRYPT_COST: '4' }).BCRYPT_COST).toBe(4);
  });

  it.each(['3', '16', '10.5', 'dez'])('recusa BCRYPT_COST=%s', (value) => {
    expect(() => validateEnv({ ...VALID, BCRYPT_COST: value })).toThrow(
      'BCRYPT_COST deve ser um número inteiro entre 4 e 15.',
    );
  });

  it('exige BCRYPT_COST de pelo menos 10 em produção', () => {
    expect(() => validateEnv({ ...VALID, NODE_ENV: 'production', BCRYPT_COST: '8' })).toThrow(
      'BCRYPT_COST deve ser pelo menos 10 em produção.',
    );
    expect(validateEnv({ ...VALID, NODE_ENV: 'production', BCRYPT_COST: '12' }).BCRYPT_COST).toBe(
      12,
    );
  });
});

describe('validateEnv: Mercado Pago', () => {
  const MP = {
    ...VALID,
    MERCADO_PAGO_ACCESS_TOKEN: 'APP_USR-teste',
    MERCADO_PAGO_COMPANY_SLUG: 'doce-teste',
  };

  it('fica desligado sem o token, mesmo com as outras preenchidas', () => {
    expect(validateEnv(VALID).MERCADO_PAGO).toBeNull();
    expect(validateEnv({ ...MP, MERCADO_PAGO_ACCESS_TOKEN: '' }).MERCADO_PAGO).toBeNull();
  });

  it('usa o modo de teste por padrão', () => {
    expect(validateEnv(MP).MERCADO_PAGO).toEqual({
      accessToken: 'APP_USR-teste',
      companySlug: 'doce-teste',
      testMode: true,
      payerEmail: '',
    });
  });

  it('exige a empresa junto com o token', () => {
    expect(() => validateEnv({ ...VALID, MERCADO_PAGO_ACCESS_TOKEN: 'x' })).toThrow(
      'MERCADO_PAGO_COMPANY_SLUG é obrigatória',
    );
  });

  it('recusa modo desconhecido e exige o e-mail do pagador em produção', () => {
    expect(() => validateEnv({ ...MP, MERCADO_PAGO_MODE: 'prod' })).toThrow('MERCADO_PAGO_MODE');
    expect(() => validateEnv({ ...MP, MERCADO_PAGO_MODE: 'production' })).toThrow(
      'MERCADO_PAGO_PAYER_EMAIL',
    );
    expect(
      validateEnv({
        ...MP,
        MERCADO_PAGO_MODE: 'production',
        MERCADO_PAGO_PAYER_EMAIL: 'caixa@loja.com.br',
      }).MERCADO_PAGO,
    ).toMatchObject({ testMode: false, payerEmail: 'caixa@loja.com.br' });
  });
});

describe('parseDurationToSeconds', () => {
  it.each([
    ['30m', 1800],
    ['8h', 28800],
    ['1d', 86400],
    ['8 horas', null],
    ['0h', null],
  ])('%s -> %s', (input, expected) => {
    expect(parseDurationToSeconds(input)).toBe(expected);
  });
});
