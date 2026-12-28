import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Between, type FindManyOptions } from 'typeorm';
import { setupApp } from '../src/app.setup';
import { businessToday } from '../src/common/utils/business-date';
import { validateEnv } from '../src/config/env.validation';
import { AuthModule } from '../src/modules/auth/auth.module';
import { Company } from '../src/modules/companies/entities/company.entity';
import { ExpenseItem } from '../src/modules/expenses/entities/expense-item.entity';
import { Expense } from '../src/modules/expenses/entities/expense.entity';
import { ExpensesModule } from '../src/modules/expenses/expenses.module';
import { Product } from '../src/modules/products/entities/product.entity';
import { ReportsModule } from '../src/modules/reports/reports.module';
import { SaleItem } from '../src/modules/sales/entities/sale-item.entity';
import { Sale } from '../src/modules/sales/entities/sale.entity';
import { UserRole } from '../src/modules/users/entities/user-role.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { ALL_SCREENS, UserScreen } from '../src/modules/users/entities/user-screen.enum';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

/** QueryBuilder falso: junta os parâmetros dos filtros e devolve uma linha de totais zerados. */
class FakeQueryBuilder {
  readonly params: Record<string, unknown> = {};

  private chain(): this {
    return this;
  }
  select() {
    return this.chain();
  }
  addSelect() {
    return this.chain();
  }
  innerJoin() {
    return this.chain();
  }
  groupBy() {
    return this.chain();
  }
  addGroupBy() {
    return this.chain();
  }
  orderBy() {
    return this.chain();
  }
  addOrderBy() {
    return this.chain();
  }
  where(_condition: string, params: Record<string, unknown>) {
    Object.assign(this.params, params);
    return this;
  }
  andWhere(_condition: string, params: Record<string, unknown>) {
    Object.assign(this.params, params);
    return this;
  }
  getRawOne(): Promise<Record<string, string>> {
    return Promise.resolve({});
  }
  getRawMany(): Promise<object[]> {
    return Promise.resolve([]);
  }
}

function fakeRepository() {
  const builders: FakeQueryBuilder[] = [];
  return {
    builders,
    createQueryBuilder: jest.fn(() => {
      const builder = new FakeQueryBuilder();
      builders.push(builder);
      return builder;
    }),
    find: jest.fn<Promise<object[]>, [FindManyOptions]>(() => Promise.resolve([])),
  };
}

describe('Relatórios e filtro por período (e2e)', () => {
  let app: INestApplication<App>;
  const empresaA = Object.assign(new Company(), {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Empresa A',
    slug: 'empresa-a',
    active: true,
  });
  const sales = fakeRepository();
  const saleItems = fakeRepository();
  const expenses = fakeRepository();
  const products = fakeRepository();

  function user(data: Partial<User>): User {
    return Object.assign(new User(), {
      passwordHash: PASSWORD_HASH,
      active: true,
      allowedScreens: [...ALL_SCREENS],
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    });
  }

  beforeAll(async () => {
    const users = new InMemoryUsersRepository([
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000001',
        companyId: null,
        company: null,
        name: 'Root',
        username: 'root',
        role: UserRole.SuperAdmin,
      }),
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000003',
        companyId: empresaA.id,
        company: empresaA,
        name: 'Bia A',
        username: 'bia',
        role: UserRole.Staff,
      }),
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000004',
        companyId: empresaA.id,
        company: empresaA,
        name: 'Caio A',
        username: 'caio',
        role: UserRole.Staff,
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
        ReportsModule,
        ExpensesModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue(users)
      .overrideProvider(getRepositoryToken(Sale))
      .useValue(sales)
      .overrideProvider(getRepositoryToken(SaleItem))
      .useValue(saleItems)
      .overrideProvider(getRepositoryToken(Expense))
      .useValue(expenses)
      .overrideProvider(getRepositoryToken(ExpenseItem))
      .useValue(fakeRepository())
      .overrideProvider(getRepositoryToken(Product))
      .useValue(products)
      .compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function tokenOf(body: object): Promise<string> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(body)
      .expect(200);
    return (response.body as { accessToken: string }).accessToken;
  }

  const colaborador = () =>
    tokenOf({ companySlug: 'empresa-a', username: 'bia', password: PASSWORD });

  it('relatórios exigem token', async () => {
    await request(app.getHttpServer())
      .get('/api/reports/summary?from=2026-11-01&to=2026-11-30')
      .expect(401);
  });

  it('super admin (sem empresa) não acessa relatórios', async () => {
    const token = await tokenOf({ username: 'root', password: PASSWORD });

    await request(app.getHttpServer())
      .get('/api/reports/stock')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('colaborador sem a tela de relatórios recebe 403', async () => {
    const token = await tokenOf({ companySlug: 'empresa-a', username: 'caio', password: PASSWORD });

    const response = await request(app.getHttpServer())
      .get('/api/reports/stock')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(response.body).toMatchObject({ message: 'Você não tem acesso a esta tela.' });
  });

  it('o resumo usa a empresa do token e o período informado', async () => {
    const token = await colaborador();

    const response = await request(app.getHttpServer())
      .get('/api/reports/summary?from=2026-11-01&to=2026-11-30')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toMatchObject({ from: '2026-11-01', to: '2026-11-30', revenue: 0 });
    for (const builder of [...sales.builders, ...saleItems.builders, ...expenses.builders]) {
      expect(builder.params).toEqual({
        companyId: empresaA.id,
        from: '2026-11-01',
        to: '2026-11-30',
        ...(expenses.builders.includes(builder) && { today: businessToday() }),
      });
    }
  });

  it('recusa período inválido com mensagem em português', async () => {
    const token = await colaborador();

    const semPeriodo = await request(app.getHttpServer())
      .get('/api/reports/products')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    expect((semPeriodo.body as { message: string[] }).message).toContain(
      'Informe a data inicial (from) no formato AAAA-MM-DD.',
    );

    const invertido = await request(app.getHttpServer())
      .get('/api/reports/sales-by-payment-method?from=2026-11-30&to=2026-11-01')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    expect((invertido.body as { message: string[] }).message).toEqual([
      'A data final (to) não pode ser anterior à data inicial (from).',
    ]);
  });

  it('recusa parâmetros desconhecidos, como companyId na query', async () => {
    const token = await colaborador();

    await request(app.getHttpServer())
      .get(
        '/api/reports/expenses-by-category?from=2026-11-01&to=2026-11-30&companyId=22222222-2222-4222-8222-222222222222',
      )
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('o estoque lista só os produtos ativos da empresa do token', async () => {
    const token = await colaborador();

    await request(app.getHttpServer())
      .get('/api/reports/stock')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(products.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { companyId: empresaA.id, active: true } }),
    );
  });

  it('a listagem de despesas aceita período opcional', async () => {
    const token = await colaborador();

    await request(app.getHttpServer())
      .get('/api/expenses')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(expenses.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { companyId: empresaA.id } }),
    );

    await request(app.getHttpServer())
      .get('/api/expenses?from=2026-11-01&to=2026-11-30')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(expenses.find).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { companyId: empresaA.id, date: Between('2026-11-01', '2026-11-30') },
      }),
    );

    await request(app.getHttpServer())
      .get('/api/expenses?from=2026-11-01')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });
});
