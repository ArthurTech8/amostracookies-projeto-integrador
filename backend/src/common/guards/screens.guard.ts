import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../modules/users/entities/user-role.enum';
import type { UserScreen } from '../../modules/users/entities/user-screen.enum';
import { SCREENS_KEY } from '../decorators/screens.decorator';
import type { AuthenticatedRequest } from '../types/auth-user';

/** Guard global: aplica `@Screens(...)` aos colaboradores. Roda depois do `RolesGuard`. */
@Injectable()
export class ScreensGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const screens = this.reflector.getAllAndOverride<UserScreen[] | undefined>(SCREENS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!screens || screens.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new ForbiddenException('Você não tem permissão para esta ação.');
    if (user.role !== UserRole.Staff) return true;

    if (!screens.some((screen) => user.allowedScreens.includes(screen))) {
      throw new ForbiddenException('Você não tem acesso a esta tela.');
    }
    return true;
  }
}
