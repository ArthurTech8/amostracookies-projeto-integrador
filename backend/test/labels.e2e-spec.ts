import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { setupApp } from '../src/app.setup';
import { validateEnv } from '../src/config/env.validation';
import { AuthModule } from '../src/modules/auth/auth.module';
import { Company } from '../src/modules/companies/entities/company.entity';
import { LabelsModule } from '../src/modules/labels/labels.module';
import { BarcodeType } from '../src/modules/products/entities/barcode-type.enum';
import { Product } from '../src/modules/products/entities/product.entity';
import { UserRole } from '../src/modules/users/entities/user-role.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { ALL_SCREENS, UserScreen } from '../src/modules/users/entities/user-screen.enum';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

const empresaA = Object.assign(new Company(), {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Empresa A',
  slug: 'empresa-a',
  active: true,
});
const empresaB = Object.assign(new Company(), {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Empresa B',
  slug: 'empresa-b',
  active: true,
});

const brigadeiroA = Object.assign(new Product(), {
  id: 'bbbbbbbb-0000-4000-8000-000000000001',
  companyId: empresaA.id,
  name: 'Brigadeiro',
  price: 2.5,
  barcode: '2000000000015',
  barcodeType: BarcodeType.Ean13,
  active: true,
});
const boloB = Object.assign(new Product(), {
  id: 'bbbbbbbb-0000-4000-8000-000000000002',
  companyId: empresaB.id,
  name: 'Bolo da B',
  price: 30,
  barcode: '2000000000015',
  barcodeType: BarcodeType.Ean13,
  active: true,
});

/** `find` em memória: filtra pela empresa e pela lista de ids (`In`), como o banco faria. */
const productsRepository = {
  find: (options: { where: { companyId: string; id: { value: unknown } } }): Promise<Product[]> => {
    const { companyId, id } = options.where;
    const ids: unknown[] = Array.isArray(id.value) ? id.value : [];
    return Promise.resolve(
      [brigadeiroA, boloB].filter((p) => p.companyId === companyId && ids.includes(p.id)),
    );
  },
};

describe('Etiquetas (e2e)', () => {
  let app: INestApplication<App>;

  function user(data: Partial<User>): User {
    return Object.assign(new User(), {
      passwordHash: PASSWORD_HASH,
      active: true,
      allowedScreens: [...ALL_SCREENS],
      role: UserRole.Staff,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    });
  }

  beforeAll(async () => {
    const users = new InMemoryUsersRepository([
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000001',
        companyId: empresaA.id,
        company: empresaA,
        name: 'Bia A',
        username: 'bia',
      }),
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000002',
        companyId: empresaA.id,
        company: empresaA,
        name: 'Caio A',
        username: 'caio',
        allowedScreens: [UserScreen.Sales],
      }),
    ]);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validate: () =>
            validateEnv({
              DATABASE_URL: 'postgresql://usuario:senha@localhost:5432/teste',
              JWT_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres',
            }),
        }),
        AuthModule,
        LabelsModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue(users)
      .overrideProvider(getRepositoryToken(Product))
      .useValue(productsRepository)
      .compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function token(username = 'bia'): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ companySlug: 'empresa-a', username, password: PASSWORD })
      .expect(200);
    return (response.body as { accessToken: string }).accessToken;
  }

  it('exige login', async () => {
    await request(app.getHttpServer())
      .post('/api/labels')
      .send({ items: [{ productId: brigadeiroA.id, quantity: 1 }] })
      .expect(401);
  });

  it('gera as etiquetas do produto da empresa com 200', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', `Bearer ${await token()}`)
      .send({ items: [{ productId: brigadeiroA.id, quantity: 4 }] })
      .expect(200);

    const body = response.body as { totalLabels: number; zpl: string };
    expect(body.totalLabels).toBe(4);
    expect(body.zpl).toContain('^FDBrigadeiro^FS');
    expect(body.zpl).toContain('^FDR$ 2,50^FS');
    expect(body.zpl).toContain('^PQ4');
  });

  it('colaborador sem a tela Produtos recebe 403', async () => {
    await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', `Bearer ${await token('caio')}`)
      .send({ items: [{ productId: brigadeiroA.id, quantity: 1 }] })
      .expect(403);
  });

  it('produto de outra empresa devolve 404, mesmo com o mesmo código de barras', async () => {
    await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', `Bearer ${await token()}`)
      .send({ items: [{ productId: boloB.id, quantity: 1 }] })
      .expect(404);
  });

  it('valida a lista: vazia, quantidade zero e produto repetido', async () => {
    const auth = `Bearer ${await token()}`;

    const empty = await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', auth)
      .send({ items: [] })
      .expect(400);
    expect((empty.body as { message: string[] }).message).toContain(
      'Escolha pelo menos um produto.',
    );

    const zero = await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', auth)
      .send({ items: [{ productId: brigadeiroA.id, quantity: 0 }] })
      .expect(400);
    expect((zero.body as { message: string[] }).message).toContain(
      'items.0.A quantidade de etiquetas deve ser maior que zero.',
    );

    await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', auth)
      .send({
        items: [
          { productId: brigadeiroA.id, quantity: 1 },
          { productId: brigadeiroA.id, quantity: 2 },
        ],
      })
      .expect(400);
  });

  it('recusa mais de 1.000 etiquetas por pedido antes de consultar os produtos', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', `Bearer ${await token()}`)
      .send({
        items: [
          { productId: brigadeiroA.id, quantity: 500 },
          { productId: 'cccccccc-0000-4000-8000-000000000001', quantity: 500 },
          { productId: 'cccccccc-0000-4000-8000-000000000002', quantity: 1 },
        ],
      })
      .expect(400);
    expect((response.body as { message: string }).message).toBe(
      'Imprima no máximo 1000 etiquetas de cada vez. Este pedido tem 1001.',
    );
  });

  it('não aceita companyId no corpo', async () => {
    await request(app.getHttpServer())
      .post('/api/labels')
      .set('Authorization', `Bearer ${await token()}`)
      .send({ companyId: empresaB.id, items: [{ productId: boloB.id, quantity: 1 }] })
      .expect(400);
  });
});
