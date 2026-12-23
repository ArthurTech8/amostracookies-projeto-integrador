import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { setupApp } from '../src/app.setup';
import { validateEnv } from '../src/config/env.validation';
import { AppearanceModule } from '../src/modules/appearance/appearance.module';
import type { AppearanceResponse } from '../src/modules/appearance/appearance-response';
import { CompanyAppearance } from '../src/modules/appearance/entities/company-appearance.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import { Company } from '../src/modules/companies/entities/company.entity';
import { UserRole } from '../src/modules/users/entities/user-role.enum';
import { User } from '../src/modules/users/entities/user.entity';
import { InMemoryUsersRepository } from './in-memory-users.repository';

const PASSWORD = 'senha-forte-1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const LOGO = '/api/appearance/images/logo';
const COVER = '/api/appearance/images/cover';

function company(id: string, slug: string): Company {
  return Object.assign(new Company(), { id, name: slug, slug, active: true, appearance: null });
}

/** Guarda o visual na própria empresa, como a relação do banco faz. */
class InMemoryAppearanceRepository {
  constructor(private readonly companies: Company[]) {}

  private company(id: string): Company {
    return this.companies.find((item) => item.id === id)!;
  }

  findOne({ where }: { where: { companyId: string } }): Promise<CompanyAppearance | null> {
    return Promise.resolve(this.company(where.companyId).appearance ?? null);
  }

  upsert(data: Partial<CompanyAppearance> & { companyId: string }): Promise<void> {
    const target = this.company(data.companyId);
    target.appearance = Object.assign(target.appearance ?? new CompanyAppearance(), data);
    return Promise.resolve();
  }

  update(where: { companyId: string }, data: Partial<CompanyAppearance>): Promise<void> {
    const { appearance } = this.company(where.companyId);
    if (appearance) Object.assign(appearance, data);
    return Promise.resolve();
  }
}

describe('Aparência por empresa (e2e)', () => {
  let app: INestApplication<App>;
  const token: Record<string, string> = {};

  beforeAll(async () => {
    const a = company('11111111-1111-4111-8111-111111111111', 'empresa-a');
    const b = company('22222222-2222-4222-8222-222222222222', 'empresa-b');
    const user = (id: number, owner: Company | null, username: string, role: UserRole): User =>
      Object.assign(new User(), {
        id: `eeeeeeee-0000-4000-8000-00000000000${id}`,
        companyId: owner?.id ?? null,
        company: owner,
        name: username,
        username,
        role,
        passwordHash: PASSWORD_HASH,
        active: true,
        // Sem nenhuma tela liberada: a logo aparece para a equipe toda mesmo assim.
        allowedScreens: [],
      });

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
        AppearanceModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue(
        new InMemoryUsersRepository([
          user(1, a, 'admin', UserRole.Admin),
          user(2, a, 'equipe', UserRole.Staff),
          user(3, b, 'admin', UserRole.Admin),
          user(4, null, 'root', UserRole.SuperAdmin),
        ]),
      )
      .overrideProvider(getRepositoryToken(CompanyAppearance))
      .useValue(new InMemoryAppearanceRepository([a, b]))
      .compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();

    const login = async (username: string, companySlug?: string): Promise<string> => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ username, password: PASSWORD, ...(companySlug ? { companySlug } : {}) })
        .expect(200);
      return (response.body as { accessToken: string }).accessToken;
    };
    token.adminA = await login('admin', 'empresa-a');
    token.staffA = await login('equipe', 'empresa-a');
    token.adminB = await login('admin', 'empresa-b');
    token.root = await login('root');
  });

  afterAll(async () => {
    await app.close();
  });

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, who: string) =>
    request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${token[who]}`);

  const appearanceOf = async (who: string): Promise<AppearanceResponse> => {
    const response = await call('get', '/api/auth/me', who).expect(200);
    return (response.body as { company: { appearance: AppearanceResponse } }).company.appearance;
  };

  it('empresa que nunca personalizou recebe o tema padrão', async () => {
    expect(await appearanceOf('adminB')).toEqual({
      theme: 'sweet',
      primaryColor: null,
      accentColor: null,
      background: 'white',
      headingFont: 'playfair_display',
      bodyFont: 'dm_sans',
      fontSize: 'normal',
      logoUpdatedAt: null,
      coverUpdatedAt: null,
    });
  });

  it('o tema salvo vale para a equipe da empresa e não muda a outra', async () => {
    await call('patch', '/api/appearance', 'adminA')
      .send({ theme: 'custom', primaryColor: ' #B95368 ', accentColor: '#f8fbc3' })
      .expect(200);

    expect(await appearanceOf('staffA')).toMatchObject({
      theme: 'custom',
      primaryColor: '#b95368',
      accentColor: '#f8fbc3',
    });
    expect(await appearanceOf('adminB')).toMatchObject({ theme: 'sweet', primaryColor: null });
  });

  it.each([
    ['cor com CSS', { primaryColor: 'red;} body{display:none' }],
    ['cor curta', { accentColor: '#fff' }],
    ['cor principal nula', { primaryColor: null }],
    ['tema desconhecido', { theme: 'neon' }],
    ['tema nulo', { theme: null }],
    ['fonte fora da lista', { headingFont: 'Comic Sans' }],
    ['campo não previsto', { css: 'body{}' }],
    ['empresa no corpo', { companyId: '22222222-2222-4222-8222-222222222222' }],
  ])('recusa %s', async (_label, body) => {
    await call('patch', '/api/appearance', 'adminA').send(body).expect(400);
  });

  it('colaborador e super admin não alteram nada', async () => {
    for (const who of ['staffA', 'root']) {
      await call('patch', '/api/appearance', who).send({ theme: 'grape' }).expect(403);
      await call('post', LOGO, who).attach('file', PNG, 'logo.png').expect(403);
      await call('delete', LOGO, who).expect(403);
    }
    expect((await appearanceOf('staffA')).theme).toBe('custom');
  });

  it('a logo enviada aparece para a equipe, e só para a própria empresa', async () => {
    await call('post', LOGO, 'adminA').attach('file', PNG, 'logo.png').expect(200);

    const image = await call('get', LOGO, 'staffA').expect(200);
    expect(image.body).toEqual(PNG);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toBe('no-store');
    expect((await appearanceOf('staffA')).logoUpdatedAt).not.toBeNull();

    await call('get', LOGO, 'adminB').expect(404);
    await request(app.getHttpServer()).get(LOGO).expect(401);
  });

  it('arquivo recusado mantém a logo anterior', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    await call('post', LOGO, 'adminA').attach('file', svg, 'logo.png').expect(400);
    await call('post', LOGO, 'adminA').expect(400);

    for (const [path, kilobytes, message] of [
      [LOGO, 301, 'A logo deve ter no máximo 300 KB.'],
      [LOGO, 900, 'A logo deve ter no máximo 300 KB.'],
      [COVER, 900, 'A foto de capa deve ter no máximo 800 KB.'],
    ] as const) {
      const content = Buffer.concat([PNG, Buffer.alloc(kilobytes * 1024)]);
      const response = await call('post', path, 'adminA')
        .attach('file', content, 'imagem.png')
        .expect(413);
      expect((response.body as { message: string }).message).toBe(message);
    }

    const image = await call('get', LOGO, 'adminA').expect(200);
    expect(image.body).toEqual(PNG);
  });

  it('remover a logo faz a rota devolver 404', async () => {
    await call('delete', LOGO, 'adminA').expect(204);
    await call('get', LOGO, 'adminA').expect(404);
    expect((await appearanceOf('adminA')).logoUpdatedAt).toBeNull();
  });

  it('tipo de imagem desconhecido devolve 404', async () => {
    await call('get', '/api/appearance/images/fundo', 'adminA').expect(404);
  });
});
