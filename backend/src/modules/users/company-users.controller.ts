import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserRole } from './entities/user-role.enum';
import type { UserResponse } from './user-response';
import { UsersService } from './users.service';

/**
 * Usuários de uma empresa, para o super admin da plataforma.
 * O super admin não pertence a nenhuma empresa, por isso a empresa vem da rota;
 * só super admins chegam aqui.
 */
@ApiTags('users')
@ApiBearerAuth()
@Roles(UserRole.SuperAdmin)
@Controller('companies/:companyId/users')
export class CompanyUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  findAll(
    @Param('companyId', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) companyId: string,
  ): Promise<UserResponse[]> {
    return this.usersService.findAll(companyId);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('companyId', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) companyId: string,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<UserResponse> {
    return this.usersService.update(companyId, user.userId, id, dto);
  }
}
