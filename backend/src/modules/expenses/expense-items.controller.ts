import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { CreateExpenseItemDto } from './dto/create-expense-item.dto';
import { ExpenseItemResponseDto, toExpenseItemResponse } from './dto/expense-response.dto';
import { ExpenseItemsService } from './expense-items.service';

/** Ingredientes e embalagens que a empresa compra. Quem registra despesas também cadastra itens. */
@ApiTags('expense-items')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Screens(UserScreen.Expenses)
@Controller('expense-items')
export class ExpenseItemsController {
  constructor(private readonly itemsService: ExpenseItemsService) {}

  /** Itens da empresa, em ordem alfabética. */
  @Get()
  async findAll(@CurrentUser() user: AuthUser): Promise<ExpenseItemResponseDto[]> {
    return (await this.itemsService.findAll(requireCompanyId(user))).map(toExpenseItemResponse);
  }

  /** Nome que só muda em acento, maiúsculas ou espaços devolve 409. */
  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExpenseItemDto,
  ): Promise<ExpenseItemResponseDto> {
    return toExpenseItemResponse(await this.itemsService.create(requireCompanyId(user), dto));
  }
}
