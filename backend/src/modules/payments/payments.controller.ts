import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Screens } from '../../common/decorators/screens.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import type { AuthUser } from '../../common/types/auth-user';
import { requireCompanyId } from '../../common/utils/require-company-id';
import { UserRole } from '../users/entities/user-role.enum';
import { UserScreen } from '../users/entities/user-screen.enum';
import { CreatePixPaymentDto } from './dto/create-pix-payment.dto';
import { PixAvailabilityDto, PixPaymentDto } from './dto/pix-payment-response.dto';
import { PixPaymentsService } from './pix-payments.service';

/** Pix com QR Code pelo Mercado Pago, para quem usa a tela de Vendas. */
@ApiTags('payments')
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Staff)
@Screens(UserScreen.Sales)
@Controller('payments/pix')
export class PaymentsController {
  constructor(private readonly pixPaymentsService: PixPaymentsService) {}

  /** Diz se a empresa pode cobrar por Pix com QR Code. */
  @Get('availability')
  getAvailability(@CurrentUser() user: AuthUser): Promise<PixAvailabilityDto> {
    return this.pixPaymentsService.getAvailability(requireCompanyId(user));
  }

  /** Cria a venda aguardando pagamento e gera o QR Code. */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePixPaymentDto): Promise<PixPaymentDto> {
    return this.pixPaymentsService.create(requireCompanyId(user), user.userId, dto);
  }

  /** Situação da cobrança. A tela consulta até o status deixar de ser `pending`. */
  @Get(':saleId')
  getStatus(
    @CurrentUser() user: AuthUser,
    @Param('saleId', ParseUuidPipe) saleId: string,
  ): Promise<PixPaymentDto> {
    return this.pixPaymentsService.getStatus(requireCompanyId(user), saleId);
  }

  /** Cancela a cobrança e devolve o estoque. Se já foi paga, devolve `approved`. */
  @Post(':saleId/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('saleId', ParseUuidPipe) saleId: string,
  ): Promise<PixPaymentDto> {
    return this.pixPaymentsService.cancel(requireCompanyId(user), saleId);
  }
}
