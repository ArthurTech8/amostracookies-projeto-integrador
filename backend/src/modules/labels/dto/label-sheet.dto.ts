import { BarcodeType } from '../../products/entities/barcode-type.enum';

/** Linha de texto da etiqueta, em pontos da impressora (origem no canto superior esquerdo). */
export class LabelTextDto {
  left!: number;
  /** Topo da linha. */
  top!: number;
  /** Altura da fonte. */
  fontHeight!: number;
  text!: string;
}

/** Código de barras da etiqueta, em pontos da impressora. */
export class LabelBarcodeDto {
  left!: number;
  top!: number;
  /** Altura das barras, sem o número impresso embaixo. */
  height!: number;
  /** Largura da barra mais fina. */
  moduleWidth!: number;
  type!: BarcodeType;
  /** Número impresso embaixo das barras. */
  value!: string;
  /** `1` = barra e `0` = espaço, cada um com `moduleWidth` pontos de largura. */
  modules!: string;
}

/** Posição de cada elemento, para a impressora virtual desenhar a etiqueta como ela sai na impressora. */
export class LabelLayoutDto {
  texts!: LabelTextDto[];
  barcode!: LabelBarcodeDto;
}

export class LabelDto {
  productId!: string;
  name!: string;
  quantity!: number;
  layout!: LabelLayoutDto;
}

/** Etiquetas prontas: o ZPL para a impressora térmica e o layout para a impressora virtual. */
export class LabelSheetDto {
  /** Resolução da impressora: 300 dpi. */
  dpi!: number;
  widthMm!: number;
  heightMm!: number;
  /** Largura da etiqueta em pontos (591 a 300 dpi). */
  widthDots!: number;
  /** Altura da etiqueta em pontos (354 a 300 dpi). */
  heightDots!: number;
  /** Soma das quantidades: total de etiquetas que a impressora vai soltar. */
  totalLabels!: number;
  /** Comandos ZPL de todas as etiquetas, prontos para enviar à impressora. */
  zpl!: string;
  labels!: LabelDto[];
}
