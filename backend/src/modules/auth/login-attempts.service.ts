import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

/** Erros seguidos permitidos antes de começar a espera. */
export const MAX_FREE_ATTEMPTS = 5;
/** Espera aplicada no 5º erro; dobra a cada erro seguinte. */
export const BASE_DELAY_MS = 30_000;
/** Teto da espera. */
export const MAX_DELAY_MS = 15 * 60_000;
/** Sem tentativas por esse tempo, o contador zera. */
export const RESET_AFTER_MS = 60 * 60_000;
/** Intervalo mínimo entre as limpezas de registros antigos. */
const CLEANUP_INTERVAL_MS = 60_000;

export const TOO_MANY_ATTEMPTS = 'Muitas tentativas de login.';

interface AttemptRecord {
  failures: number;
  blockedUntil: number;
  lastAttemptAt: number;
}

export interface TooManyAttemptsBody {
  statusCode: number;
  message: string;
  retryAfterSeconds: number;
}

/** Espera, em ms, depois de `failures` erros seguidos. */
export function delayForFailures(failures: number): number {
  if (failures < MAX_FREE_ATTEMPTS) return 0;
  return Math.min(BASE_DELAY_MS * 2 ** (failures - MAX_FREE_ATTEMPTS), MAX_DELAY_MS);
}

/** Texto da espera em português, ex.: "30 segundos", "2 minutos". */
export function formatWait(seconds: number): string {
  if (seconds < 60) return seconds === 1 ? '1 segundo' : `${seconds} segundos`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
}

/**
 * Conta os erros de login por conta + IP, em memória.
 * Após 5 erros seguidos, exige uma espera que começa em 30s e dobra até 15min.
 * O contador zera com um login certo ou após 1h sem tentativas, e também quando o servidor reinicia.
 */
@Injectable()
export class LoginAttemptsService {
  private readonly records = new Map<string, AttemptRecord>();
  private lastCleanupAt = 0;

  static buildKey(companySlug: string | undefined, username: string, ip: string): string {
    return JSON.stringify([companySlug ?? '', username, ip]);
  }

  /** Lança 429 se a chave ainda estiver esperando. */
  assertCanAttempt(key: string): void {
    const record = this.activeRecord(key);
    if (!record) return;

    const remainingMs = record.blockedUntil - Date.now();
    if (remainingMs <= 0) return;

    const retryAfterSeconds = Math.ceil(remainingMs / 1000);
    const body: TooManyAttemptsBody = {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: `${TOO_MANY_ATTEMPTS} Aguarde ${formatWait(retryAfterSeconds)} e tente novamente.`,
      retryAfterSeconds,
    };
    throw new HttpException(body, HttpStatus.TOO_MANY_REQUESTS);
  }

  registerFailure(key: string): void {
    const now = Date.now();
    this.cleanup(now);

    const failures = (this.activeRecord(key)?.failures ?? 0) + 1;
    this.records.set(key, {
      failures,
      blockedUntil: now + delayForFailures(failures),
      lastAttemptAt: now,
    });
  }

  reset(key: string): void {
    this.records.delete(key);
  }

  /** Registro da chave, ignorando o que passou de 1h sem tentativas. */
  private activeRecord(key: string): AttemptRecord | undefined {
    const record = this.records.get(key);
    if (record && Date.now() - record.lastAttemptAt >= RESET_AFTER_MS) {
      this.records.delete(key);
      return undefined;
    }
    return record;
  }

  private cleanup(now: number): void {
    if (now - this.lastCleanupAt < CLEANUP_INTERVAL_MS) return;
    this.lastCleanupAt = now;
    for (const [key, record] of this.records) {
      if (now - record.lastAttemptAt >= RESET_AFTER_MS) this.records.delete(key);
    }
  }
}
