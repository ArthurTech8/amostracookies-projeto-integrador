import { OmitType } from '@nestjs/swagger';
import { CreateSaleDto } from '../../sales/dto/create-sale.dto';

/** Os mesmos dados de uma venda. A forma de pagamento é sempre Pix. */
export class CreatePixPaymentDto extends OmitType(CreateSaleDto, ['paymentMethod'] as const) {}
