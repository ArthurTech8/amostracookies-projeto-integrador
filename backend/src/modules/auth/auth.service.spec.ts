import { HttpStatus, UnauthorizedException, type HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { hashSync } from 'bcryptjs';
import type { FindOneOptions } from 'typeorm';
import { PasswordService } from '../../common/password/password.service';
import type { JwtPayload } from '../../common/types/auth-user';
import type { Env } from '../../config/env.validation';
import { toAppearanceResponse } from '../appearance/appearance-response';
import { Company } from '../companies/entities/company.entity';
import { UserRole } from '../users/entities/user-role.enum';
import { User } from '../users/entities/user.entity';
import { AuthService, INVALID_LOGIN } from './auth.service';
import { LoginAttemptsService, MAX_FREE_ATTEMPTS } from './login-attempts.service';

const PASSWORD = 'senha-correta';
const PASSWORD_HASH = hashSync(PASSWORD, 4);
const IP = '203.0.113.10';

function makeCompany(overrides: Partial<Company> = {}): Company {
  return Object.assign(new Company(), {
    id: 'company-a',
    name: 'Empresa A',
    slug: 'empresa-a',
    active: true,
    ...overrides,
  });
}

function makeUser(overrides: Partial<User> = {}): User {
  const company = overrides.company === undefined ? makeCompany() : overrides.company;
  return Object.assign(new User(), {
    id: 'user-1',
    companyId: company?.id ?? null,
    company,
    name: 'Ana',
    username: 'ana',
    passwordHash: PASSWORD_HASH,
    role: UserRole.Admin,
    active: true,
    ...overrides,
  });
}

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  const findOne = jest.fn<Promise<User | null>, [FindOneOptions<User>]>();

  beforeEach(async () => {
    findOne.mockReset();
    jwtService = new JwtService({ secret: 'segredo-de-teste-com-mais-de-32-caracteres' });
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: JwtService, useValue: jwtService },
        { provide: getRepositoryToken(User), useValue: { findOne } },
        // Serviço real com custo baixo: o login confere a senha de verdade.
        PasswordService,
        LoginAttemptsService,
        { provide: ConfigService, useValue: new ConfigService<Env, true>({ BCRYPT_COST: 4 }) },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  it('autentica usuário da empresa e devolve token com companyId e papel', async () => {
    findOne.mockResolvedValue(makeUser());

    const result = await service.login(
      {
        companySlug: 'empresa-a',
        username: 'ana',
        password: PASSWORD,
      },
      IP,
    );

    expect(findOne.mock.calls[0][0].where).toEqual({
      username: 'ana',
      company: { slug: 'empresa-a' },
    });
    const payload = await jwtService.verifyAsync<JwtPayload>(result.accessToken);
    expect(payload).toMatchObject({ sub: 'user-1', companyId: 'company-a', role: UserRole.Admin });
    expect(result.user).toEqual({
      id: 'user-1',
      name: 'Ana',
      username: 'ana',
      role: UserRole.Admin,
      company: {
        id: 'company-a',
        name: 'Empresa A',
        slug: 'empresa-a',
        appearance: toAppearanceResponse(null),
      },
    });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('o mesmo usuário em empresas diferentes entra cada um na sua empresa', async () => {
    findOne.mockImplementation((options) => {
      const where = options.where as { company?: { slug: string } };
      const slug = where.company?.slug;
      const company = makeCompany({ id: `id-${slug}`, slug, name: `Empresa ${slug}` });
      return Promise.resolve(makeUser({ id: `ana-${slug}`, company }));
    });

    const a = await service.login(
      {
        companySlug: 'empresa-a',
        username: 'ana',
        password: PASSWORD,
      },
      IP,
    );
    const b = await service.login(
      {
        companySlug: 'empresa-b',
        username: 'ana',
        password: PASSWORD,
      },
      IP,
    );

    expect(a.user.company?.id).toBe('id-empresa-a');
    expect(b.user.company?.id).toBe('id-empresa-b');
    expect(a.user.id).not.toBe(b.user.id);
  });

  it('sem código da empresa, só procura super admin sem empresa', async () => {
    findOne.mockResolvedValue(
      makeUser({ id: 'root', company: null, companyId: null, role: UserRole.SuperAdmin }),
    );

    const result = await service.login({ username: 'root', password: PASSWORD }, IP);

    expect(findOne.mock.calls[0][0].where).toMatchObject({
      username: 'root',
      role: UserRole.SuperAdmin,
    });
    expect(result.user.company).toBeNull();
    expect(result.user.role).toBe(UserRole.SuperAdmin);
  });

  it.each([
    ['empresa ou usuário inexistente', () => null, PASSWORD],
    ['senha errada', () => makeUser(), 'senha-errada'],
    ['usuário inativo', () => makeUser({ active: false }), PASSWORD],
    ['empresa inativa', () => makeUser({ company: makeCompany({ active: false }) }), PASSWORD],
  ])('recusa login com a mesma mensagem: %s', async (_case, buildUser, password) => {
    findOne.mockResolvedValue(buildUser());

    const attempt = service.login({ companySlug: 'empresa-a', username: 'ana', password }, IP);

    await expect(attempt).rejects.toThrow(UnauthorizedException);
    await expect(attempt).rejects.toThrow(INVALID_LOGIN);
  });

  it('me devolve o perfil do usuário do token', async () => {
    findOne.mockResolvedValue(makeUser());

    const profile = await service.me({
      userId: 'user-1',
      companyId: 'company-a',
      role: UserRole.Admin,
      allowedScreens: [],
    });

    expect(profile.username).toBe('ana');
    expect(profile.company?.slug).toBe('empresa-a');
  });

  describe('limite de tentativas', () => {
    const credentials = { companySlug: 'empresa-a', username: 'ana' };

    async function failTimes(times: number, ip = IP): Promise<void> {
      for (let i = 0; i < times; i++) {
        await expect(
          service.login({ ...credentials, password: 'senha-errada' }, ip),
        ).rejects.toThrow(INVALID_LOGIN);
      }
    }

    it('após 5 erros recusa com 429 sem consultar o banco, mesmo com a senha certa', async () => {
      findOne.mockResolvedValue(makeUser());
      await failTimes(MAX_FREE_ATTEMPTS);
      findOne.mockClear();

      const error = await service
        .login({ ...credentials, password: PASSWORD }, IP)
        .catch((e: HttpException) => e);

      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect((error as HttpException).getResponse()).toMatchObject({ retryAfterSeconds: 30 });
      expect(findOne).not.toHaveBeenCalled();
    });

    it('login certo antes do 5º erro zera o contador', async () => {
      findOne.mockResolvedValue(makeUser());
      await failTimes(MAX_FREE_ATTEMPTS - 1);
      await service.login({ ...credentials, password: PASSWORD }, IP);

      await failTimes(MAX_FREE_ATTEMPTS - 1);
      await expect(
        service.login({ ...credentials, password: PASSWORD }, IP),
      ).resolves.toBeDefined();
    });

    it('o bloqueio de um IP não afeta a mesma conta em outro IP', async () => {
      findOne.mockResolvedValue(makeUser());
      await failTimes(MAX_FREE_ATTEMPTS);

      await expect(
        service.login({ ...credentials, password: PASSWORD }, '198.51.100.7'),
      ).resolves.toBeDefined();
    });
  });
});
