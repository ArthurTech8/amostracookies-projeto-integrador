import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { PeriodQueryDto } from '../../common/dto/period-query.dto';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import {
  ExpenseCategoryReportItemDto,
  PaymentMethodReportItemDto,
  ProductSalesReportItemDto,
  ReportSummaryDto,
  StockReportDto,
} from './dto/report-responses.dto';
import { ReportsService } from './reports.service';

/**
 * Relatórios da empresa do token. Os de período exigem `?from=AAAA-MM-DD&to=AAAA-MM-DD`
 * (dois dias incluídos, no máximo 366 dias).
 */
@ApiTags('reports')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /** Faturamento, custos, despesas e lucro do período. */
  @Get('summary')
  @Screens(UserScreen.Reports)
  getSummary(
    @CurrentUser() user: AuthUser,
    @Query() period: PeriodQueryDto,
  ): Promise<ReportSummaryDto> {
    return this.reportsService.getSummary(requireCompanyId(user), period);
  }

  /** Vendas por produto no período, dos mais vendidos para os menos vendidos. */
  @Get('products')
  @Screens(UserScreen.Reports)
  getProductSales(
    @CurrentUser() user: AuthUser,
    @Query() period: PeriodQueryDto,
  ): Promise<ProductSalesReportItemDto[]> {
    return this.reportsService.getProductSales(requireCompanyId(user), period);
  }

  /** Despesas por categoria no período. */
  @Get('expenses-by-category')
  @Screens(UserScreen.Reports)
  getExpensesByCategory(
    @CurrentUser() user: AuthUser,
    @Query() period: PeriodQueryDto,
  ): Promise<ExpenseCategoryReportItemDto[]> {
    return this.reportsService.getExpensesByCategory(requireCompanyId(user), period);
  }

  /** Vendas por forma de pagamento no período. */
  @Get('sales-by-payment-method')
  @Screens(UserScreen.Reports)
  getSalesByPaymentMethod(
    @CurrentUser() user: AuthUser,
    @Query() period: PeriodQueryDto,
  ): Promise<PaymentMethodReportItemDto[]> {
    return this.reportsService.getSalesByPaymentMethod(requireCompanyId(user), period);
  }

  /** Estoque atual dos produtos ativos, com custo parado e alerta de estoque mínimo. */
  @Get('stock')
  @Screens(UserScreen.Reports)
  getStock(@CurrentUser() user: AuthUser): Promise<StockReportDto> {
    return this.reportsService.getStock(requireCompanyId(user));
  }
}
