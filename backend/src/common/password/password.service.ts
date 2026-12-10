import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation';
import { hashPassword, verifyPassword } from '../utils/password';

/** Senha usada só para gerar o hash falso; nunca é aceita como senha de ninguém. */
const DUMMY_PASSWORD = 'senha-que-nunca-confere';

/** Hash e conferência de senhas com o custo do bcrypt definido em `BCRYPT_COST`. */
@Injectable()
export class PasswordService {
  private readonly cost: number;
  /** Gerado uma vez, na primeira conferência sem usuário. */
  private dummyHash?: Promise<string>;

  constructor(config: ConfigService<Env, true>) {
    this.cost = config.get('BCRYPT_COST', { infer: true });
  }

  hash(plain: string): Promise<string> {
    return hashPassword(plain, this.cost);
  }

  /**
   * Confere a senha. Sem hash (usuário inexistente), compara com um hash falso e devolve
   * `false`, para o tempo de resposta não revelar se o usuário ou a empresa existem.
   */
  async verify(plain: string, passwordHash: string | null | undefined): Promise<boolean> {
    if (passwordHash) return verifyPassword(plain, passwordHash);
    this.dummyHash ??= hashPassword(DUMMY_PASSWORD, this.cost);
    await verifyPassword(plain, await this.dummyHash);
    return false;
  }
}
