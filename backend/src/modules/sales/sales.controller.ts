import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import { OptionalPeriodQueryDto } from '../../common/dto/period-query.dto';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { CreateSaleDto } from './dto/create-sale.dto';
import { Sale } from './entities/sale.entity';
import { SalesService } from './sales.service';

/** Vendas da empresa do token. Admins e colaboradores registram; só admins excluem. */
@ApiTags('sales')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  /** Sem `from` e `to`, lista todas as vendas concluídas; com eles, só as do período (dois dias incluídos). */
  @Get()
  @Screens(UserScreen.Sales, UserScreen.Dashboard, UserScreen.Reports)
  findAll(@CurrentUser() user: AuthUser, @Query() period: OptionalPeriodQueryDto): Promise<Sale[]> {
    return this.salesService.findAll(requireCompanyId(user), period);
  }

  /** Uma venda, em qualquer status. */
  @Get(':id')
  @Screens(UserScreen.Sales, UserScreen.Dashboard, UserScreen.Reports)
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseUuidPipe) id: string): Promise<Sale> {
    return this.salesService.findOne(requireCompanyId(user), id);
  }

  /** Registra a venda e baixa o estoque dos produtos. */
  @Post()
  @Screens(UserScreen.Sales)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto): Promise<Sale> {
    return this.salesService.create(requireCompanyId(user), user.userId, dto);
  }

  /** Exclui uma venda concluída e devolve o estoque dos produtos. Outros status devolvem 409. */
  @Delete(':id')
  @Screens(UserScreen.Sales)
  @Roles(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUuidPipe) id: string): Promise<void> {
    return this.salesService.remove(requireCompanyId(user), id);
  }
}
