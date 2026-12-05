import { Transform } from 'class-transformer';
import { toTrimmed } from '../../../common/validation/patterns';
import { IsBarcode } from './is-barcode.validator';

/** Busca de produto pelo código de barras (`?code=...`), usada pelo caixa e pelo cadastro por bipagem. */
export class BarcodeQueryDto {
  /** Código lido pelo leitor ou digitado: EAN-13, EAN-8, UPC-A ou Code 128. */
  @Transform(toTrimmed)
  @IsBarcode()
  code!: string;
}
