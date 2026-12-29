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
import { ALL_SCREENS } from '../src/modules/users/entities/user-screen.enum';
import { UsersModule } from '../src/modules/users/users.module';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

function company(id: string, slug: string): Company {
  return Object.assign(new Company(), { id, name: `Empresa ${slug}`, slug, active: true });
}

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

interface LoginBody {
  accessToken: string;
  user: { id: string; role: UserRole; company: { slug: string } | null };
}

describe('Autenticação e isolamento por empresa (e2e)', () => {
  let app: INestApplication<App>;
  const empresaA = company('11111111-1111-4111-8111-111111111111', 'empresa-a');
  const empresaB = company('22222222-2222-4222-8222-222222222222', 'empresa-b');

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
        id: 'aaaaaaaa-0000-4000-8000-000000000002',
        companyId: empresaA.id,
        company: empresaA,
        name: 'Ana A',
        username: 'ana',
        role: UserRole.Admin,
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
        companyId: empresaB.id,
        company: empresaB,
        name: 'Ana B',
        username: 'ana',
        role: UserRole.Admin,
      }),
      // Usada só no teste de limite de tentativas, para não bloquear os outros casos.
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000005',
        companyId: empresaB.id,
        company: empresaB,
        name: 'Carla B',
        username: 'carla',
        role: UserRole.Staff,
      }),
      // Usados só nos testes de limite por IP.
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000006',
        companyId: empresaB.id,
        company: empresaB,
        name: 'Duda B',
        username: 'duda',
        role: UserRole.Staff,
      }),
      user({
        id: 'aaaaaaaa-0000-4000-8000-000000000007',
        companyId: empresaB.id,
        company: empresaB,
        name: 'Enzo B',
        username: 'enzo',
        role: UserRole.Staff,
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

  async function login(body: object): Promise<LoginBody> {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(body)
      .expect(200);
    return response.body as LoginBody;
  }

  it('rotas protegidas exigem token', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('o mesmo usuário em duas empresas entra cada um na sua', async () => {
    const a = await login({ companySlug: 'empresa-a', username: 'ana', password: PASSWORD });
    const b = await login({ companySlug: 'Empresa-B', username: ' ANA ', password: PASSWORD });

    expect(a.user.company?.slug).toBe('empresa-a');
    expect(b.user.company?.slug).toBe('empresa-b');
    expect(a.user.id).not.toBe(b.user.id);
  });

  it('recusa senha errada com mensagem genérica', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ companySlug: 'empresa-a', username: 'ana', password: 'errada-123' })
      .expect(401);
    expect((response.body as { message: string }).message).toBe(
      'Empresa, usuário ou senha inválidos.',
    );
  });

  it('super admin entra sem código da empresa', async () => {
    const root = await login({ username: 'root', password: PASSWORD });
    expect(root.user).toMatchObject({ role: UserRole.SuperAdmin, company: null });
  });

  it('admin vê só os usuários da própria empresa', async () => {
    const { accessToken } = await login({
      companySlug: 'empresa-a',
      username: 'ana',
      password: PASSWORD,
    });

    const response = await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const list = response.body as { companyId: string; passwordHash?: string }[];
    expect(list).toHaveLength(2);
    expect(list.every((u) => u.companyId === empresaA.id)).toBe(true);
    expect(list.every((u) => u.passwordHash === undefined)).toBe(true);
  });

  it('não aceita companyId no corpo da requisição', async () => {
    const { accessToken } = await login({
      companySlug: 'empresa-a',
      username: 'ana',
      password: PASSWORD,
    });

    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Intrusa',
        username: 'intrusa',
        password: PASSWORD,
        role: UserRole.Staff,
        companyId: empresaB.id,
      })
      .expect(400);
  });

  it('admin não edita usuário de outra empresa', async () => {
    const { accessToken } = await login({
      companySlug: 'empresa-a',
      username: 'ana',
      password: PASSWORD,
    });

    await request(app.getHttpServer())
      .patch('/api/users/aaaaaaaa-0000-4000-8000-000000000004')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Hackeada' })
      .expect(404);
  });

  it('colaborador não acessa a gestão de usuários', async () => {
    const { accessToken } = await login({
      companySlug: 'empresa-a',
      username: 'bia',
      password: PASSWORD,
    });

    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
  });

  it('após 5 senhas erradas bloqueia com 429, mesmo com a senha certa', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < 5; i++) {
      await request(server)
        .post('/api/auth/login')
        .send({ companySlug: 'empresa-b', username: 'carla', password: 'errada-123' })
        .expect(401);
    }

    const blocked = await request(server)
      .post('/api/auth/login')
      .send({ companySlug: 'empresa-b', username: 'carla', password: PASSWORD })
      .expect(429);
    expect(blocked.body).toEqual({
      statusCode: 429,
      message: 'Muitas tentativas de login. Aguarde 30 segundos e tente novamente.',
      retryAfterSeconds: 30,
    });

    // Outra conta da mesma empresa continua entrando.
    await login({ companySlug: 'empresa-b', username: 'ana', password: PASSWORD });
  });

  it('erros de um IP não bloqueiam a mesma conta em outro IP', async () => {
    const loginFrom = (ip: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ companySlug: 'empresa-b', username: 'duda', password });

    for (let attempt = 0; attempt < 5; attempt++) {
      await loginFrom('203.0.113.1', 'senha-errada').expect(401);
    }
    await loginFrom('203.0.113.1', PASSWORD).expect(429);
    await loginFrom('198.51.100.7', PASSWORD).expect(200);
  });

  it('IP inventado no X-Forwarded-For não escapa do bloqueio', async () => {
    // O proxy acrescenta o IP real no fim da lista; o que vem antes foi enviado pelo cliente.
    const loginWithForgedIp = (forgedIp: string, password: string) =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Forwarded-For', `${forgedIp}, 10.0.0.50`)
        .send({ companySlug: 'empresa-b', username: 'enzo', password });

    for (let attempt = 1; attempt <= 5; attempt++) {
      await loginWithForgedIp(`203.0.113.${attempt}`, 'senha-errada').expect(401);
    }
    await loginWithForgedIp('203.0.113.6', PASSWORD).expect(429);
  });
});
