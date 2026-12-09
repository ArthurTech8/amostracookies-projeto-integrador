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
import { UserRole } from '../src/modules/users/entities/user-role.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { UsersModule } from '../src/modules/users/users.module';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);
const ADMIN_ID = 'cccccccc-0000-4000-8000-000000000001';

interface ApiUser {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
}

describe('Tela de Usuários: fluxo da branch feat/perfis-acesso (e2e)', () => {
  let app: INestApplication<App>;
  const empresa = Object.assign(new Company(), {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Empresa C',
    slug: 'empresa-c',
    active: true,
  });

  let usersRepo: InMemoryUsersRepository;

  beforeAll(async () => {
    const users = new InMemoryUsersRepository([
      Object.assign(new User(), {
        id: ADMIN_ID,
        companyId: empresa.id,
        company: empresa,
        name: 'Carla',
        username: 'carla',
        role: UserRole.Admin,
        passwordHash: PASSWORD_HASH,
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    ]);
    usersRepo = users;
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
        UsersModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue(users)
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer();
  async function token(username: string, password = PASSWORD): Promise<string> {
    const res = await request(server())
      .post('/api/auth/login')
      .send({ companySlug: 'empresa-c', username, password })
      .expect(200);
    return (res.body as { accessToken: string }).accessToken;
  }

  let adminToken: string;
  let staffId: string;

  it('cadastra colaborador com o payload exato do usersService.create', async () => {
    adminToken = await token('carla');
    const res = await request(server())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Davi', username: 'davi.s-1_', password: PASSWORD, role: 'staff' })
      .expect(201);
    const body = res.body as ApiUser & { passwordHash?: string };
    expect(body).toMatchObject({ username: 'davi.s-1_', role: 'staff', active: true });
    expect(body.passwordHash).toBeUndefined();
    staffId = body.id;
    // O mock em memória não resolve a relação `company` (o Postgres resolveria pelo join).
    const stored = usersRepo.users.find((u) => u.id === staffId);
    if (stored) stored.company = empresa;
  });

  it('colaborador novo consegue entrar, mas recebe 403 em /users', async () => {
    const staffToken = await token('davi.s-1_');
    await request(server())
      .get('/api/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  it('edição com troca de senha (sem role quando é o próprio admin) funciona', async () => {
    await request(server())
      .patch(`/api/users/${ADMIN_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Carla Souza' })
      .expect(200);
    await request(server())
      .patch(`/api/users/${staffId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Davi', role: 'staff', password: 'outra-senha-9' })
      .expect(200);
    await token('davi.s-1_', 'outra-senha-9');
  });

  it('API recusa alterar username (a tela desabilita o campo)', async () => {
    await request(server())
      .patch(`/api/users/${staffId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ username: 'novo' })
      .expect(400);
  });

  it('admin não consegue se rebaixar nem se desativar via HTTP', async () => {
    for (const body of [{ role: 'staff' }, { active: false }]) {
      await request(server())
        .patch(`/api/users/${ADMIN_ID}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(body)
        .expect(400);
    }
  });

  it('usuário desativado perde o acesso já na próxima requisição e não loga', async () => {
    const staffToken = await token('davi.s-1_', 'outra-senha-9');
    await request(server())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(server())
      .patch(`/api/users/${staffId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false })
      .expect(200);

    await request(server())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(401);
    await request(server())
      .post('/api/auth/login')
      .send({ companySlug: 'empresa-c', username: 'davi.s-1_', password: 'outra-senha-9' })
      .expect(401);
  });

  it('reativado volta a entrar; promovido a admin acessa /users', async () => {
    await request(server())
      .patch(`/api/users/${staffId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: true, role: 'admin' })
      .expect(200);
    const promoted = await token('davi.s-1_', 'outra-senha-9');
    await request(server())
      .get('/api/users')
      .set('Authorization', `Bearer ${promoted}`)
      .expect(200);
  });

  it('com dois admins, um pode rebaixar o outro', async () => {
    const davi = await token('davi.s-1_', 'outra-senha-9');
    const res = await request(server())
      .patch(`/api/users/${ADMIN_ID}`)
      .set('Authorization', `Bearer ${davi}`)
      .send({ role: 'staff' })
      .expect(200);
    expect((res.body as ApiUser).role).toBe('staff');
  });

  it('token antigo do admin rebaixado perde acesso a /users', async () => {
    await request(server())
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);
  });
});
