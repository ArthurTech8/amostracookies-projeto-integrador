import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from '../companies/entities/company.entity';
import { SalesModule } from '../sales/sales.module';
import { Payment } from './entities/payment.entity';
import { MercadoPagoGateway } from './mercado-pago.gateway';
import { PaymentsController } from './payments.controller';
import { PixExpirationTask } from './pix-expiration.task';
import { PixPaymentsService } from './pix-payments.service';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Company]), SalesModule],
  controllers: [PaymentsController],
  providers: [MercadoPagoGateway, PixPaymentsService, PixExpirationTask],
})
export class PaymentsModule {}
