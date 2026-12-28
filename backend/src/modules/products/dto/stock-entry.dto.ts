import { IsNumber, Max, Min } from 'class-validator';
import { QUANTITY_DECIMALS } from '../../../common/utils/quantity';
import { MAX_STOCK } from './create-product.dto';

export class StockEntryDto {
  /** Quantidade que entra no estoque: unidades inteiras, ou kg com até 3 casas. */
  @IsNumber(
    { maxDecimalPlaces: QUANTITY_DECIMALS, allowNaN: false, allowInfinity: false },
    { message: 'A quantidade deve ser um número com até 3 casas decimais.' },
  )
  @Min(0.001, { message: 'A quantidade deve ser maior que zero.' })
  @Max(MAX_STOCK, { message: 'A quantidade é maior que a permitida.' })
  quantity!: number;
}
