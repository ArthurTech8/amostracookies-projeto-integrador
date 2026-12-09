import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { OptionalPeriodQueryDto } from '../../common/dto/period-query.dto';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { Expense } from './entities/expense.entity';
import { ExpensesService } from './expenses.service';

const uuidPipe = new ParseUUIDPipe({ errorHttpStatusCode: 404 });

/** Despesas da empresa do token. Admins e colaboradores registram; só admins alteram e excluem. */
@ApiTags('expenses')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  /** Sem `from` e `to`, lista todas as despesas; com eles, só as do período (dois dias incluídos). */
  @Get()
  @Screens(UserScreen.Expenses, UserScreen.Dashboard, UserScreen.Reports)
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() period: OptionalPeriodQueryDto,
  ): Promise<Expense[]> {
    return this.expensesService.findAll(requireCompanyId(user), period);
  }

  @Get(':id')
  @Screens(UserScreen.Expenses, UserScreen.Dashboard, UserScreen.Reports)
  findOne(@CurrentUser() user: AuthUser, @Param('id', uuidPipe) id: string): Promise<Expense> {
    return this.expensesService.findOne(requireCompanyId(user), id);
  }

  @Post()
  @Screens(UserScreen.Expenses)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateExpenseDto): Promise<Expense> {
    return this.expensesService.create(requireCompanyId(user), user.userId, dto);
  }

  @Patch(':id')
  @Screens(UserScreen.Expenses)
  @Roles(UserRole.Admin)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', uuidPipe) id: string,
    @Body() dto: UpdateExpenseDto,
  ): Promise<Expense> {
    return this.expensesService.update(requireCompanyId(user), id, dto);
  }

  @Delete(':id')
  @Screens(UserScreen.Expenses)
  @Roles(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthUser, @Param('id', uuidPipe) id: string): Promise<void> {
    return this.expensesService.remove(requireCompanyId(user), id);
  }
}
