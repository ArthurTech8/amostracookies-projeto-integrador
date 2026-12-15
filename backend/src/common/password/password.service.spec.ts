import { ConfigService } from '@nestjs/config';
import { getRounds } from 'bcryptjs';
import type { Env } from '../../config/env.validation';
import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService(new ConfigService<Env, true>({ BCRYPT_COST: 4 }));

  it('gera hash com o custo da configuração e confere a senha certa', async () => {
    const hash = await service.hash('senha-forte-1');

    expect(hash).not.toBe('senha-forte-1');
    expect(getRounds(hash)).toBe(4);
    await expect(service.verify('senha-forte-1', hash)).resolves.toBe(true);
    await expect(service.verify('senha-errada', hash)).resolves.toBe(false);
  });

  it.each([undefined, null, ''])('sem hash (%p) devolve false', async (missing) => {
    await expect(service.verify('senha-que-nunca-confere', missing)).resolves.toBe(false);
  });
});
