import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { UserRole } from '../../modules/users/entities/user-role.enum';
import { UserScreen } from '../../modules/users/entities/user-screen.enum';
import type { AuthUser } from '../types/auth-user';
import { ScreensGuard } from './screens.guard';

function contextFor(user: AuthUser): ExecutionContext {
  return new ExecutionContextHost([{ user }]);
}

describe('ScreensGuard', () => {
  const reflector = new Reflector();
  const guard = new ScreensGuard(reflector);

  beforeEach(() => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserScreen.Sales, UserScreen.Dashboard]);
  });

  const staff = (allowedScreens: UserScreen[]): AuthUser => ({
    userId: 'staff-1',
    companyId: 'company-a',
    role: UserRole.Staff,
    allowedScreens,
  });

  it('recusa colaborador sem nenhuma das telas exigidas', () => {
    expect(() => guard.canActivate(contextFor(staff([UserScreen.Expenses])))).toThrow(
      ForbiddenException,
    );
  });

  it('libera colaborador com uma das telas exigidas', () => {
    expect(guard.canActivate(contextFor(staff([UserScreen.Dashboard])))).toBe(true);
  });

  it('libera admin mesmo sem telas na lista', () => {
    const admin: AuthUser = {
      userId: 'admin-1',
      companyId: 'company-a',
      role: UserRole.Admin,
      allowedScreens: [],
    };
    expect(guard.canActivate(contextFor(admin))).toBe(true);
  });

  it('libera rota sem @Screens', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextFor(staff([])))).toBe(true);
  });
});
