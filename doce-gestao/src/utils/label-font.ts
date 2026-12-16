/** Fonte das etiquetas (Roboto Condensed Bold, declarada no `style.css`). */
export const LABEL_FONT_FAMILY = 'Label Roboto Condensed'
const LABEL_FONT_WEIGHT = 700

let loading: Promise<void> | null = null

/**
 * Carrega a fonte das etiquetas uma vez só. A prévia e a impressão esperam por ela,
 * para não desenhar nem imprimir com a fonte do sistema.
 */
export function loadLabelFont(): Promise<void> {
  loading ??= document.fonts
    .load(`${LABEL_FONT_WEIGHT} 30px "${LABEL_FONT_FAMILY}"`)
    .then(() => undefined)
    .catch(() => undefined)
  return loading
}

let context: CanvasRenderingContext2D | null = null

/** Largura do texto na fonte das etiquetas, na mesma unidade de `size` (pontos da etiqueta). */
export function measureLabelText(text: string, size: number): number {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return 0
  context.font = `${LABEL_FONT_WEIGHT} ${size}px "${LABEL_FONT_FAMILY}"`
  return context.measureText(text).width
}
