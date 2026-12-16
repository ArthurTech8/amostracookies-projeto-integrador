import { HttpException, HttpStatus } from '@nestjs/common';
import {
  delayForFailures,
  formatWait,
  LoginAttemptsService,
  MAX_FREE_ATTEMPTS,
  RESET_AFTER_MS,
  type TooManyAttemptsBody,
} from './login-attempts.service';

const KEY = LoginAttemptsService.buildKey('empresa-a', 'ana', '203.0.113.10');

describe('LoginAttemptsService', () => {
  let service: LoginAttemptsService;
  let now: number;

  beforeEach(() => {
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    service = new LoginAttemptsService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function fail(times: number, key = KEY): void {
    for (let i = 0; i < times; i++) service.registerFailure(key);
  }

  function blockedBody(key = KEY): TooManyAttemptsBody | null {
    try {
      service.assertCanAttempt(key);
      return null;
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      return (error as HttpException).getResponse() as TooManyAttemptsBody;
    }
  }

  it('4 erros seguidos ainda não bloqueiam', () => {
    fail(MAX_FREE_ATTEMPTS - 1);
    expect(blockedBody()).toBeNull();
  });

  it('o 5º erro bloqueia por 30 segundos', () => {
    fail(MAX_FREE_ATTEMPTS);

    expect(blockedBody()).toEqual({
      statusCode: 429,
      message: 'Muitas tentativas de login. Aguarde 30 segundos e tente novamente.',
      retryAfterSeconds: 30,
    });

    now += 29_000;
    expect(blockedBody()?.retryAfterSeconds).toBe(1);
    now += 1_000;
    expect(blockedBody()).toBeNull();
  });

  it('a espera dobra a cada erro e para em 15 minutos', () => {
    fail(MAX_FREE_ATTEMPTS - 1);
    // 5º, 6º, 7º, 8º, 9º, 10º e 11º erros.
    const expectedSeconds = [30, 60, 120, 240, 480, 900, 900];
    for (const seconds of expectedSeconds) {
      service.registerFailure(KEY);
      expect(blockedBody()?.retryAfterSeconds).toBe(seconds);
      now += seconds * 1000; // espera acabar antes do próximo erro
    }
  });

  it('a mensagem mostra minutos quando a espera passa de 1 minuto', () => {
    fail(MAX_FREE_ATTEMPTS + 2);
    expect(blockedBody()?.message).toBe(
      'Muitas tentativas de login. Aguarde 2 minutos e tente novamente.',
    );
  });

  it('reset zera o contador', () => {
    fail(MAX_FREE_ATTEMPTS);
    service.reset(KEY);

    expect(blockedBody()).toBeNull();
    fail(MAX_FREE_ATTEMPTS - 1);
    expect(blockedBody()).toBeNull();
  });

  it('após 1h sem tentativas o contador zera', () => {
    fail(MAX_FREE_ATTEMPTS + 3);
    now += RESET_AFTER_MS;

    expect(blockedBody()).toBeNull();
    service.registerFailure(KEY);
    expect(blockedBody()).toBeNull();
  });

  it('outro IP ou outra empresa tem contador próprio', () => {
    fail(MAX_FREE_ATTEMPTS);

    expect(
      blockedBody(LoginAttemptsService.buildKey('empresa-a', 'ana', '198.51.100.7')),
    ).toBeNull();
    expect(
      blockedBody(LoginAttemptsService.buildKey('empresa-b', 'ana', '203.0.113.10')),
    ).toBeNull();
    expect(blockedBody(LoginAttemptsService.buildKey(undefined, 'ana', '203.0.113.10'))).toBeNull();
  });

  it('delayForFailures e formatWait seguem a escala', () => {
    expect([4, 5, 6, 9, 10, 20].map(delayForFailures)).toEqual([
      0, 30_000, 60_000, 480_000, 900_000, 900_000,
    ]);
    expect(formatWait(1)).toBe('1 segundo');
    expect(formatWait(45)).toBe('45 segundos');
    expect(formatWait(60)).toBe('1 minuto');
    expect(formatWait(61)).toBe('2 minutos');
  });
});
