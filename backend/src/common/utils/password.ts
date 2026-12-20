import { compare, hash } from 'bcryptjs';

/** Custo padrão do bcrypt, usado quando `BCRYPT_COST` não é informado. */
export const DEFAULT_BCRYPT_COST = 10;

/**
 * Funções do bcrypt. Na API, use o `PasswordService` (custo vindo da configuração);
 * chame estas funções direto só em scripts de CLI, como o seed.
 */
export function hashPassword(plain: string, cost: number = DEFAULT_BCRYPT_COST): Promise<string> {
  return hash(plain, cost);
}

export function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  return compare(plain, passwordHash);
}
