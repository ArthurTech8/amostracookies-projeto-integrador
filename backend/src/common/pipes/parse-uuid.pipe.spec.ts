import { NotFoundException } from '@nestjs/common';
import { ParseUuidPipe } from './parse-uuid.pipe';

describe('ParseUuidPipe', () => {
  const pipe = new ParseUuidPipe();
  const metadata = { type: 'param' as const, data: 'id' };

  it('devolve o UUID válido sem alterar', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    await expect(pipe.transform(id, metadata)).resolves.toBe(id);
  });

  it.each(['abc', '1 OR 1=1', "' OR '1'='1"])('responde 404 para "%s"', async (value) => {
    await expect(pipe.transform(value, metadata)).rejects.toBeInstanceOf(NotFoundException);
  });
});
