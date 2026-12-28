import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { ExpenseResponseDto } from './dto/expense-response.dto';
import { ListExpensesQueryDto } from './dto/list-expenses-query.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { ExpensesService } from './expenses.service';

/** Despesas da empresa do token. Admins e colaboradores registram; só admins alteram, lançam antes da data e excluem. */
@ApiTags('expenses')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('expenses')
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  /**
   * Sem `from` e `to`, lista todas as despesas; com eles, só as do período (dois dias incluídos).
   * `status=posted` traz só as lançadas e `status=scheduled`, só as agendadas (data futura).
   */
  @Get()
  @Screens(UserScreen.Expenses, UserScreen.Dashboard, UserScreen.Reports)
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: ListExpensesQueryDto,
  ): Promise<ExpenseResponseDto[]> {
    return this.expensesService.findAll(requireCompanyId(user), query);
  }

  @Get(':id')
  @Screens(UserScreen.Expenses, UserScreen.Dashboard, UserScreen.Reports)
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUuidPipe) id: string,
  ): Promise<ExpenseResponseDto> {
    return this.expensesService.findOne(requireCompanyId(user), id);
  }

  @Post()
  @Screens(UserScreen.Expenses)
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExpenseDto,
  ): Promise<ExpenseResponseDto> {
    return this.expensesService.create(requireCompanyId(user), user.userId, dto);
  }

  @Patch(':id')
  @Screens(UserScreen.Expenses)
  @Roles(UserRole.Admin)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateExpenseDto,
  ): Promise<ExpenseResponseDto> {
    return this.expensesService.update(requireCompanyId(user), id, dto);
  }

  /** "Lançar agora": muda a data de uma despesa agendada para hoje. Já lançada devolve 409. */
  @Post(':id/post-now')
  @Screens(UserScreen.Expenses)
  @Roles(UserRole.Admin)
  @HttpCode(HttpStatus.OK)
  postNow(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUuidPipe) id: string,
  ): Promise<ExpenseResponseDto> {
    return this.expensesService.postNow(requireCompanyId(user), id);
  }

  @Delete(':id')
  @Screens(UserScreen.Expenses)
  @Roles(UserRole.Admin)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUuidPipe) id: string): Promise<void> {
    return this.expensesService.remove(requireCompanyId(user), id);
  }
}
