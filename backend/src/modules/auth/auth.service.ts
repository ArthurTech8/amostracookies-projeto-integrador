import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { PasswordService } from '../../common/password/password.service';
import type { AuthUser, JwtPayload } from '../../common/types/auth-user';
import { toAppearanceResponse, type AppearanceResponse } from '../appearance/appearance-response';
import { UserRole } from '../users/entities/user-role.enum';
import type { UserScreen } from '../users/entities/user-screen.enum';
import { User } from '../users/entities/user.entity';
import { LoginDto } from './dto/login.dto';
import { LoginAttemptsService } from './login-attempts.service';

export const INVALID_LOGIN = 'Empresa, usuário ou senha inválidos.';

export interface AuthProfile {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  /** Telas liberadas (para staff; admins acessam todas). */
  allowedScreens: UserScreen[];
  company: { id: string; name: string; slug: string; appearance: AppearanceResponse } | null;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthProfile;
}

function toAuthProfile(user: User): AuthProfile {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    allowedScreens: user.allowedScreens,
    company: user.company
      ? {
          id: user.company.id,
          name: user.company.name,
          slug: user.company.slug,
          appearance: toAppearanceResponse(user.company.appearance),
        }
      : null,
  };
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly passwordService: PasswordService,
    private readonly loginAttempts: LoginAttemptsService,
  ) {}

  /**
   * Com `companySlug`: procura o usuário dentro daquela empresa.
   * Sem `companySlug`: só aceita super admin.
   * Qualquer falha devolve a mesma mensagem, sem revelar o que estava errado.
   * Após 5 erros seguidos da mesma conta e IP, recusa com 429 até acabar a espera.
   */
  async login(dto: LoginDto, ip: string): Promise<LoginResponse> {
    const attemptKey = LoginAttemptsService.buildKey(dto.companySlug, dto.username, ip);
    this.loginAttempts.assertCanAttempt(attemptKey);

    const user = await this.usersRepository.findOne({
      where: dto.companySlug
        ? { username: dto.username, company: { slug: dto.companySlug } }
        : { username: dto.username, companyId: IsNull(), role: UserRole.SuperAdmin },
      relations: { company: { appearance: true } },
      select: {
        id: true,
        companyId: true,
        name: true,
        username: true,
        passwordHash: true,
        role: true,
        active: true,
        allowedScreens: true,
        company: {
          id: true,
          name: true,
          slug: true,
          active: true,
          appearance: {
            companyId: true,
            theme: true,
            primaryColor: true,
            accentColor: true,
            background: true,
            headingFont: true,
            bodyFont: true,
            fontSize: true,
            logoUpdatedAt: true,
            coverUpdatedAt: true,
          },
        },
      },
    });

    // Sem usuário, confere contra um hash falso: o tempo de resposta não revela se ele existe.
    const passwordMatches = await this.passwordService.verify(dto.password, user?.passwordHash);
    if (!user || !passwordMatches || !user.active || (user.company && !user.company.active)) {
      this.loginAttempts.registerFailure(attemptKey);
      throw new UnauthorizedException(INVALID_LOGIN);
    }

    this.loginAttempts.reset(attemptKey);

    const payload: JwtPayload = { sub: user.id, companyId: user.companyId, role: user.role };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      user: toAuthProfile(user),
    };
  }

  async me(authUser: AuthUser): Promise<AuthProfile> {
    const user = await this.usersRepository.findOne({
      where: { id: authUser.userId },
      relations: { company: { appearance: true } },
    });
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada.');
    return toAuthProfile(user);
  }
}
