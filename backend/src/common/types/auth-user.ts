import type { Request } from 'express';
import type { UserRole } from '../../modules/users/entities/user-role.enum';
import type { UserScreen } from '../../modules/users/entities/user-screen.enum';

/** Conteúdo assinado no JWT. */
export interface JwtPayload {
  sub: string;
  companyId: string | null;
  role: UserRole;
}

/** Usuário autenticado disponível nos controllers via `@CurrentUser()`. */
export interface AuthUser {
  userId: string;
  companyId: string | null;
  role: UserRole;
  /** Telas liberadas, lidas do banco a cada requisição. */
  allowedScreens: UserScreen[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}
