import type { User } from './entities/user.entity';
import type { UserRole } from './entities/user-role.enum';
import type { UserScreen } from './entities/user-screen.enum';

/** Formato de usuário devolvido pela API. Nunca inclui o hash da senha. */
export interface UserResponse {
  id: string;
  companyId: string | null;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
  allowedScreens: UserScreen[];
  createdAt: Date;
  updatedAt: Date;
}

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    companyId: user.companyId,
    name: user.name,
    username: user.username,
    role: user.role,
    active: user.active,
    allowedScreens: user.allowedScreens,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
