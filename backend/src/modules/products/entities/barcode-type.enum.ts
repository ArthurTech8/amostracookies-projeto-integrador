/** Simbologias de código de barras aceitas no cadastro de produtos. */
export enum BarcodeType {
  /** EAN-13: código de fábrica (13 dígitos) ou código interno gerado pelo sistema (prefixo 20). */
  Ean13 = 'ean13',
  /** EAN-8: código curto de fábrica (8 dígitos). */
  Ean8 = 'ean8',
  /** Code 128: códigos alfanuméricos de fornecedores ou de outros sistemas. */
  Code128 = 'code128',
}
