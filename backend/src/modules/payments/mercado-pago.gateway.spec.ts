import type { ConfigService } from '@nestjs/config';
import type { Env, MercadoPagoEnv } from '../../config/env.validation';
import { MercadoPagoGateway } from './mercado-pago.gateway';

const SETTINGS: MercadoPagoEnv = {
  accessToken: 'APP_USR-teste',
  companySlug: 'doce-teste',
  testMode: true,
  payerEmail: '',
};

const ORDER = {
  id: 'ORD1',
  status: 'action_required',
  status_detail: 'waiting_transfer',
  total_amount: '14.50',
  external_reference: 'sale-1',
  transactions: {
    payments: [{ payment_method: { id: 'pix', qr_code: '000201', qr_code_base64: 'iVBOR' } }],
  },
};

const INPUT = { saleId: 'sale-1', amount: 14.5, idempotencyKey: 'chave-1' };

function makeGateway(settings: MercadoPagoEnv | null): MercadoPagoGateway {
  return new MercadoPagoGateway({ get: () => settings } as unknown as ConfigService<Env, true>);
}

describe('MercadoPagoGateway', () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch');

  function respond(body: object, status = 200): void {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    );
  }

  function call(index: number): { url: string; body: unknown; headers: Record<string, string> } {
    const [url, init] = fetchMock.mock.calls[index];
    return {
      url: url as string,
      body: init?.body ? JSON.parse(init.body as string) : undefined,
      headers: init?.headers as Record<string, string>,
    };
  }

  beforeEach(() => fetchMock.mockReset());
  afterAll(() => fetchMock.mockRestore());

  it('cria a cobrança Pix com o valor em texto, a venda como referência e o comprador de teste', async () => {
    respond(ORDER, 201);

    const order = await makeGateway(SETTINGS).createPix(INPUT);

    expect(call(0).url).toBe('https://api.mercadopago.com/v1/orders');
    expect(call(0).headers).toMatchObject({
      Authorization: 'Bearer APP_USR-teste',
      'X-Idempotency-Key': 'chave-1',
    });
    expect(call(0).body).toEqual({
      type: 'online',
      processing_mode: 'automatic',
      external_reference: 'sale-1',
      total_amount: '14.50',
      payer: { email: 'test_payer@example.com', first_name: 'APRO' },
      transactions: {
        payments: [
          {
            amount: '14.50',
            payment_method: { id: 'pix', type: 'bank_transfer' },
            expiration_time: 'PT35M',
          },
        ],
      },
    });
    expect(order).toEqual({
      id: 'ORD1',
      paid: false,
      closed: false,
      amount: 14.5,
      reference: 'sale-1',
      qrCode: '000201',
      qrCodeBase64: 'iVBOR',
    });
  });

  it('em produção, envia o e-mail da loja e nunca o comprador que aprova sozinho', async () => {
    respond(ORDER, 201);

    await makeGateway({ ...SETTINGS, testMode: false, payerEmail: 'caixa@loja.com.br' }).createPix(
      INPUT,
    );

    expect(call(0).body).toMatchObject({ payer: { email: 'caixa@loja.com.br' } });
    expect(JSON.stringify(call(0).body)).not.toContain('APRO');
  });

  it('não reaproveita no cancelamento a chave de idempotência da criação', async () => {
    const gateway = makeGateway(SETTINGS);
    respond(ORDER, 201);
    respond({ ...ORDER, status: 'canceled' });

    await gateway.createPix(INPUT);
    await gateway.cancel('ORD1');

    expect(call(1).url).toBe('https://api.mercadopago.com/v1/orders/ORD1/cancel');
    expect(call(1).headers['X-Idempotency-Key']).not.toBe('chave-1');
  });

  it.each([
    ['processed', 'accredited', true, false],
    ['processed', 'partially_refunded', false, false],
    ['action_required', 'waiting_transfer', false, false],
    ['canceled', 'canceled', false, true],
    ['expired', 'expired', false, true],
  ])('status %s/%s: pago=%s, encerrado=%s', async (status, statusDetail, paid, closed) => {
    respond({ ...ORDER, status, status_detail: statusDetail });

    expect(await makeGateway(SETTINGS).find('ORD1')).toMatchObject({ paid, closed });
  });

  it('repassa o status HTTP quando o Mercado Pago recusa', async () => {
    respond({ errors: [{ code: 'cannot_cancel_order' }] }, 409);

    await expect(makeGateway(SETTINGS).cancel('ORD1')).rejects.toMatchObject({ status: 409 });
  });

  it('sem configuração, não chama o Mercado Pago', async () => {
    const gateway = makeGateway(null);

    expect(gateway.companySlug).toBeNull();
    await expect(gateway.find('ORD1')).rejects.toThrow('Mercado Pago não configurado.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
