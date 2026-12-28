import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { setupApp } from '../src/app.setup';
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
import { ALL_SCREENS, UserScreen } from '../src/modules/users/entities/user-screen.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { UsersModule } from '../src/modules/users/users.module';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);
const JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';

const A = Object.assign(new Company(), {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Empresa A',
  slug: 'empresa-a',
  active: true,
});
const B = Object.assign(new Company(), {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Empresa B',
  slug: 'empresa-b',
  active: true,
});

const ID = {
  root: 'dddddddd-0000-4000-8000-000000000001',
  adminA: 'dddddddd-0000-4000-8000-000000000002',
  adminA2: 'dddddddd-0000-4000-8000-000000000003',
  staffSales: 'dddddddd-0000-4000-8000-000000000004',
  staffExpenses: 'dddddddd-0000-4000-8000-000000000005',
  adminB: 'dddddddd-0000-4000-8000-000000000006',
  staffB: 'dddddddd-0000-4000-8000-000000000007',
};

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

describe('Segurança: escalada de privilégios e injeção (e2e)', () => {
  let app: INestApplication<App>;
  let repo: InMemoryUsersRepository;
  const t: Record<string, string> = {};

  beforeAll(async () => {
    repo = new InMemoryUsersRepository([
      user({
        id: ID.root,
        companyId: null,
        company: null,
        name: 'Root',
        username: 'root',
        role: UserRole.SuperAdmin,
      }),
      user({
        id: ID.adminA,
        companyId: A.id,
        company: A,
        name: 'Ana',
        username: 'ana',
        role: UserRole.Admin,
      }),
      user({
        id: ID.adminA2,
        companyId: A.id,
        company: A,
        name: 'Alice',
        username: 'alice',
        role: UserRole.Admin,
      }),
      user({
        id: ID.staffSales,
        companyId: A.id,
        company: A,
        name: 'Bia',
        username: 'bia',
        role: UserRole.Staff,
        allowedScreens: [UserScreen.Sales],
      }),
      user({
        id: ID.staffExpenses,
        companyId: A.id,
        company: A,
        name: 'Caio',
        username: 'caio',
        role: UserRole.Staff,
        allowedScreens: [UserScreen.Expenses],
      }),
      user({
        id: ID.adminB,
        companyId: B.id,
        company: B,
        name: 'Beto',
        username: 'beto',
        role: UserRole.Admin,
      }),
      user({
        id: ID.staffB,
        companyId: B.id,
        company: B,
        name: 'Duda',
        username: 'duda',
        role: UserRole.Staff,
      }),
    ]);

    const empty = { find: () => Promise.resolve([]), findOne: () => Promise.resolve(null) };
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validate: () =>
            validateEnv({
              DATABASE_URL: 'postgresql://usuario:senha@localhost:5432/teste',
              JWT_SECRET,
            }),
        }),
        AuthModule,
        UsersModule,
        ExpensesModule,
        ReportsModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue(repo)
      .overrideProvider(getRepositoryToken(Expense))
      .useValue(empty)
      .overrideProvider(getRepositoryToken(ExpenseItem))
      .useValue(empty)
      .overrideProvider(getRepositoryToken(Sale))
      .useValue(empty)
      .overrideProvider(getRepositoryToken(SaleItem))
      .useValue(empty)
      .overrideProvider(getRepositoryToken(Product))
      .useValue(empty)
      .compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();

    const login = async (username: string, companySlug?: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ ...(companySlug ? { companySlug } : {}), username, password: PASSWORD })
        .expect(200);
      return (res.body as { accessToken: string }).accessToken;
    };
    t.root = await login('root');
    t.adminA = await login('ana', 'empresa-a');
    t.staffSales = await login('bia', 'empresa-a');
    t.staffExpenses = await login('caio', 'empresa-a');
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, token?: string) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const find = (id: string) => repo.users.find((u) => u.id === id)!;

  describe('token adulterado', () => {
    it('JWT assinado com outro segredo é recusado', async () => {
      const forged = await new JwtService({
        secret: 'outro-segredo-qualquer-com-32-caracteres',
      }).signAsync({
        sub: ID.adminA,
        companyId: A.id,
        role: UserRole.SuperAdmin,
      });
      await call('get', '/api/users', forged).expect(401);
    });

    it('JWT com alg "none" é recusado', async () => {
      const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const none = `${enc({ alg: 'none', typ: 'JWT' })}.${enc({ sub: ID.staffSales, role: 'admin' })}.`;
      await call('get', '/api/users', none).expect(401);
    });

    it('o papel do token não vale: staff com JWT válido dizendo "admin" continua staff', async () => {
      const lying = await new JwtService({ secret: JWT_SECRET }).signAsync({
        sub: ID.staffSales,
        companyId: A.id,
        role: UserRole.Admin,
      });
      await call('get', '/api/users', lying).expect(403);
    });
  });

  describe('colaborador tentando ampliar o próprio acesso', () => {
    it('não lê telas que não tem (despesas e relatórios)', async () => {
      await call('get', '/api/expenses', t.staffSales).expect(403);
      await call('get', '/api/reports/summary?from=2026-01-01&to=2026-01-31', t.staffSales).expect(
        403,
      );
      await call('post', '/api/expenses', t.staffSales).send({}).expect(403);
      await call('get', '/api/expense-items', t.staffSales).expect(403);
    });

    it('com a tela de despesas, vê os itens, mas só admin lança antes da data, edita e exclui', async () => {
      const path = `/api/expenses/${ID.staffExpenses}`;
      await call('get', '/api/expense-items', t.staffExpenses).expect(200);
      await call('post', `${path}/post-now`, t.staffExpenses).expect(403);
      await call('patch', path, t.staffExpenses).send({ amount: 1 }).expect(403);
      await call('delete', path, t.staffExpenses).expect(403);
      // Para o admin, a permissão passa e a despesa inexistente devolve 404.
      await call('post', `${path}/post-now`, t.adminA).expect(404);
    });

    it('lê a tela que tem', async () => {
      await call('get', '/api/expenses', t.staffExpenses).expect(200);
      await call(
        'get',
        '/api/reports/summary?from=2026-01-01&to=2026-01-31',
        t.staffExpenses,
      ).expect(403);
    });

    it('não altera as próprias telas nem o próprio papel', async () => {
      await call('patch', `/api/users/${ID.staffSales}`, t.staffSales)
        .send({ allowedScreens: ALL_SCREENS })
        .expect(403);
      await call('patch', `/api/users/${ID.staffSales}`, t.staffSales)
        .send({ role: 'admin' })
        .expect(403);
      expect(find(ID.staffSales).allowedScreens).toEqual([UserScreen.Sales]);
      expect(find(ID.staffSales).role).toBe(UserRole.Staff);
    });

    it('não usa as rotas do super admin', async () => {
      await call('get', `/api/companies/${A.id}/users`, t.staffSales).expect(403);
      await call('patch', `/api/companies/${A.id}/users/${ID.staffSales}`, t.staffSales)
        .send({ allowedScreens: ALL_SCREENS })
        .expect(403);
      await call('post', '/api/users', t.staffSales)
        .send({ name: 'Eu', username: 'eu2', password: PASSWORD, role: 'admin' })
        .expect(403);
    });
  });

  describe('admin tentando sair da própria empresa ou virar super admin', () => {
    it('não usa /companies/:id/users (nem da própria empresa)', async () => {
      await call('get', `/api/companies/${B.id}/users`, t.adminA).expect(403);
      await call('get', `/api/companies/${A.id}/users`, t.adminA).expect(403);
      await call('patch', `/api/companies/${B.id}/users/${ID.staffB}`, t.adminA)
        .send({ active: false })
        .expect(403);
      expect(find(ID.staffB).active).toBe(true);
    });

    it('não edita usuário de outra empresa por /users/:id', async () => {
      await call('patch', `/api/users/${ID.staffB}`, t.adminA).send({ active: false }).expect(404);
    });

    it('não promove ninguém a super_admin', async () => {
      await call('patch', `/api/users/${ID.staffSales}`, t.adminA)
        .send({ role: 'super_admin' })
        .expect(400);
      await call('post', '/api/users', t.adminA)
        .send({ name: 'Raiz', username: 'raiz', password: PASSWORD, role: 'super_admin' })
        .expect(400);
    });

    it('não injeta campos protegidos (mass assignment)', async () => {
      for (const body of [
        { companyId: B.id },
        { passwordHash: 'x' },
        { id: ID.adminB },
        { username: 'outro' },
        { company: { id: B.id } },
      ]) {
        await call('patch', `/api/users/${ID.staffSales}`, t.adminA).send(body).expect(400);
      }
      expect(find(ID.staffSales).companyId).toBe(A.id);
    });

    it('não restringe telas de admin (admin sempre tem todas)', async () => {
      await call('patch', `/api/users/${ID.adminA2}`, t.adminA)
        .send({ allowedScreens: [UserScreen.Sales] })
        .expect(400);
    });
  });

  describe('injeção em allowedScreens e parâmetros', () => {
    it.each([
      ['string com SQL', ["sales'); DROP TABLE users;--"]],
      ['tela inexistente "users"', ['users']],
      ['__proto__', ['__proto__']],
      ['lista vazia', []],
      ['repetida', ['sales', 'sales']],
      ['não é lista', 'sales'],
      ['objeto operador', [{ $ne: null }]],
      ['número', [1]],
    ])('recusa %s', async (_label, value) => {
      await call('patch', `/api/users/${ID.staffSales}`, t.adminA)
        .send({ allowedScreens: value })
        .expect(400);
      expect(find(ID.staffSales).allowedScreens).toEqual([UserScreen.Sales]);
    });

    it('allowedScreens: null (comportamento documentado)', async () => {
      const res = await call('patch', `/api/users/${ID.staffExpenses}`, t.adminA).send({
        allowedScreens: null,
      });
      // Registro do comportamento atual para o relatório.
      console.log(
        'allowedScreens=null ->',
        res.status,
        JSON.stringify(find(ID.staffExpenses).allowedScreens),
      );
      expect(res.status).not.toBe(500);
      find(ID.staffExpenses).allowedScreens = [UserScreen.Expenses];
    });

    it('__proto__ no corpo não altera papel nem status', async () => {
      const res = await call('patch', `/api/users/${ID.staffSales}`, t.adminA)
        .set('Content-Type', 'application/json')
        .send('{"name":"Bia","__proto__":{"role":"admin","active":false}}');
      expect([200, 400]).toContain(res.status);
      expect(find(ID.staffSales).role).toBe(UserRole.Staff);
      expect(find(ID.staffSales).active).toBe(true);
      expect(({} as Record<string, unknown>).role).toBeUndefined();
    });

    it('SQL na rota é barrado pelo ParseUUIDPipe', async () => {
      await call('get', `/api/companies/${encodeURIComponent("' OR 1=1--")}/users`, t.root).expect(
        404,
      );
      await call('patch', `/api/users/${encodeURIComponent('1 OR 1=1')}`, t.adminA)
        .send({})
        .expect(404);
    });

    it('query de período com SQL é recusada', async () => {
      await call(
        'get',
        `/api/expenses?from=${encodeURIComponent("2026-01-01' OR '1'='1")}&to=2026-01-31`,
        t.staffExpenses,
      ).expect(400);
    });
  });

  describe('super admin', () => {
    it('não edita usuário de B passando a empresa A na rota', async () => {
      await call('patch', `/api/companies/${A.id}/users/${ID.staffB}`, t.root)
        .send({ active: false })
        .expect(404);
      expect(find(ID.staffB).active).toBe(true);
    });

    it('não cria super admin pela rota de empresa', async () => {
      await call('patch', `/api/companies/${A.id}/users/${ID.staffSales}`, t.root)
        .send({ role: 'super_admin' })
        .expect(400);
    });

    it('não acessa dados de negócio nem /users da empresa', async () => {
      await call('get', '/api/expenses', t.root).expect(403);
      await call('get', '/api/users', t.root).expect(403);
    });

    it('não consegue deixar a empresa sem admin', async () => {
      await call('patch', `/api/companies/${B.id}/users/${ID.adminB}`, t.root)
        .send({ role: 'staff' })
        .expect(400);
    });
  });

  describe('revogação imediata', () => {
    it('tirar a tela vale já na próxima requisição do token antigo', async () => {
      await call('get', '/api/expenses', t.staffExpenses).expect(200);
      await call('patch', `/api/users/${ID.staffExpenses}`, t.adminA)
        .send({ allowedScreens: [UserScreen.Sales] })
        .expect(200);
      await call('get', '/api/expenses', t.staffExpenses).expect(403);
    });
  });
});
