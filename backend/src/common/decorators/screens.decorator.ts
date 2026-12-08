import { SetMetadata } from '@nestjs/common';
import type { UserScreen } from '../../modules/users/entities/user-screen.enum';

export const SCREENS_KEY = 'screens';

/**
 * Exige que o colaborador (staff) tenha pelo menos uma das telas informadas liberada.
 * Admins e super admins não são afetados.
 */
export const Screens = (...screens: UserScreen[]) => SetMetadata(SCREENS_KEY, screens);
