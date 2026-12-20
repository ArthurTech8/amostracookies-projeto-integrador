import { Global, Module, type INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { DeepPartial, EntityTarget, FindOneOptions } from 'typeorm';
import { setupApp } from '../src/app.setup';
import { validateEnv } from '../src/config/env.validation';
import { AuthModule } from '../src/modules/auth/auth.module';
import { Company } from '../src/modules/companies/entities/company.entity';
import { BarcodeType } from '../src/modules/products/entities/barcode-type.enum';
import { Product } from '../src/modules/products/entities/product.entity';
import { ProductsModule } from '../src/modules/products/products.module';
import { UserRole } from '../src/modules/users/entities/user-role.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { ALL_SCREENS } from '../src/modules/users/entities/user-screen.enum';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

/** Produtos em memória, com o mesmo índice único (empresa + código) do banco. */
class InMemoryProducts {
  readonly items: Product[] = [];

  private matches(product: Product, where: object): boolean {
    const fields = new Map<string, unknown>(Object.entries(product));
    return Object.entries(where).every(([key, value]) => fields.get(key) === value);
  }

  findOne(options: FindOneOptions<Product>): Promise<Product | null> {
    const where = (options.where ?? {}) as object;
    return Promise.resolve(this.items.find((p) => this.matches(p, where)) ?? null);
  }

  find(options: { where: object }): Promise<Product[]> {
    return Promise.resolve(this.items.filter((p) => this.matches(p, options.where)));
  }

  save(product: Product): Promise<Product> {
    product.id ??= randomUUID();
    const clash = this.items.find(
      (p) =>
        p.id !== product.id && p.companyId === product.companyId && p.barcode === product.barcode,
    );
    if (clash) throw new Error('índice único violado');
    if (!this.items.includes(product)) this.items.push(product);
    return Promise.resolve(product);
  }

  /** Maior código interno (`20...`, EAN-13) da empresa, como a consulta do service. */
  lastInternalBarcode(companyId: string): string | null {
    const codes = this.items
      .filter(
        (p) =>
          p.companyId === companyId &&
          p.barcodeType === BarcodeType.Ean13 &&
          p.barcode.startsWith('20'),
      )
      .map((p) => p.barcode)
      .sort();
    return codes.at(-1) ?? null;
  }
}

describe('Código de barras dos produtos (e2e)', () => {
  let app: INestApplication<App>;
  const products = new InMemoryProducts();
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

  const manager = {
    findOne: (target: EntityTarget<unknown>, options: FindOneOptions<Product>) =>
      target === Company ? Promise.resolve(empresaA) : products.findOne(options),
    create: (_target: EntityTarget<Product>, data: DeepPartial<Product>) =>
      Object.assign(new Product(), data),
    save: (product: Product) => products.save(product),
    createQueryBuilder: () => {
      let companyId = '';
      const builder = {
        select: () => builder,
        where: (_sql: string, params: { companyId: string }) => {
          companyId = params.companyId;
          return builder;
        },
        andWhere: () => builder,
        getRawOne: () => Promise.resolve({ lastBarcode: products.lastInternalBarcode(companyId) }),
      };
      return builder;
    },
  };
  const productsRepository = {
    findOne: (options: FindOneOptions<Product>) => products.findOne(options),
    find: (options: { where: object }) => products.find(options),
    save: (product: Product) => products.save(product),
    manager,
  };
  const dataSource = {
    transaction: (work: (m: typeof manager) => Promise<unknown>) => work(manager),
  };

  @Global()
  @Module({
    providers: [{ provide: getDataSourceToken(), useValue: dataSource }],
    exports: [getDataSourceToken()],
  })
  class FakeDataSourceModule {}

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
        companyId: empresaB.id,
        company: empresaB,
        name: 'Bia B',
        username: 'bia',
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
        FakeDataSourceModule,
        AuthModule,
        ProductsModule,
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

  async function tokenOf(companySlug: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ companySlug, username: 'bia', password: PASSWORD })
      .expect(200);
    return (response.body as { accessToken: string }).accessToken;
  }

  const body = { name: 'Cupcake', category: 'Cupcakes', cost: 4.5, price: 8 };

  it('cadastra com código de fábrica e encontra o produto pela bipagem', async () => {
    const token = await tokenOf('empresa-a');

    const created = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...body, barcode: '7891000315507' })
      .expect(201);
    expect(created.body).toMatchObject({ barcode: '7891000315507', barcodeType: 'ean13' });

    const found = await request(app.getHttpServer())
      .get('/api/products/by-barcode?code=7891000315507')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((found.body as { id: string }).id).toBe((created.body as { id: string }).id);
  });

  it('cadastro sem código recebe um EAN-13 interno, em sequência', async () => {
    const token = await tokenOf('empresa-a');

    const first = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...body, name: 'Brigadeiro' })
      .expect(201);
    const second = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...body, name: 'Beijinho' })
      .expect(201);

    expect((first.body as Product).barcode).toBe('2000000000015');
    expect((second.body as Product).barcode).toBe('2000000000022');
  });

  it('recusa com 409 código repetido na mesma empresa', async () => {
    const token = await tokenOf('empresa-a');

    const response = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...body, name: 'Outro', barcode: '7891000315507' })
      .expect(409);
    expect((response.body as { message: string }).message).toBe(
      'O código de barras 7891000315507 já pertence ao produto "Cupcake".',
    );
  });

  it('o mesmo código é permitido em outra empresa, e cada uma só vê o seu produto', async () => {
    const tokenB = await tokenOf('empresa-b');

    const created = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ ...body, name: 'Cupcake da B', barcode: '7891000315507' })
      .expect(201);

    const found = await request(app.getHttpServer())
      .get('/api/products/by-barcode?code=7891000315507')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    expect(found.body).toMatchObject({
      id: (created.body as { id: string }).id,
      name: 'Cupcake da B',
      companyId: empresaB.id,
    });
  });

  it('código não cadastrado na empresa devolve 404 com mensagem clara', async () => {
    const token = await tokenOf('empresa-b');

    const response = await request(app.getHttpServer())
      .get('/api/products/by-barcode?code=96385074')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    expect((response.body as { message: string }).message).toBe(
      'Nenhum produto cadastrado com este código de barras.',
    );
  });

  it('dígito verificador errado é recusado antes de consultar, com 400', async () => {
    const token = await tokenOf('empresa-a');

    const response = await request(app.getHttpServer())
      .get('/api/products/by-barcode?code=7891000315508')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    expect((response.body as { message: string[] }).message).toEqual([
      'Código EAN-13 inválido: o dígito verificador não confere. Leia ou digite o código novamente.',
    ]);
  });

  it('o código é obrigatório: não pode ser removido na edição', async () => {
    const token = await tokenOf('empresa-a');
    const [product] = await products.find({ where: { companyId: empresaA.id } });

    const response = await request(app.getHttpServer())
      .patch(`/api/products/${product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ barcode: null })
      .expect(400);
    expect((response.body as { message: string[] }).message).toEqual([
      'O código de barras é obrigatório e não pode ser removido.',
    ]);
  });
});
