<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { LabelLayout } from '../types'
import { LABEL_FONT_FAMILY, loadLabelFont, measureLabelText } from '../utils/label-font'

/** Etiqueta de 50 × 30 mm a 300 dpi, em pontos da impressora (os mesmos da API). */
const WIDTH = 591
const HEIGHT = 354
/** Posição da linha de base em relação ao topo da linha, como na fonte da impressora. */
const BASELINE = 0.82
const BARCODE_TEXT_SIZE = 28
const BARCODE_TEXT_GAP = 30

const props = defineProps<{ layout: LabelLayout; label: string }>()

const fontReady = ref(false)
onMounted(async () => {
  await loadLabelFont()
  fontReady.value = true
})

/**
 * Cada linha de texto com a largura máxima permitida. Uma linha que passar da área útil
 * (mesma margem dos dois lados) é apertada com `textLength`, para nunca sair da etiqueta.
 */
const texts = computed(() =>
  props.layout.texts.map((text) => {
    const maxWidth = WIDTH - text.left * 2
    const overflows = fontReady.value && measureLabelText(text.text, text.fontHeight) > maxWidth
    return {
      ...text,
      baseline: text.top + text.fontHeight * BASELINE,
      fit: overflows ? maxWidth : null,
    }
  }),
)

/** As barras num `path` só: um retângulo para cada sequência de `1` em `modules`. */
const barsPath = computed(() => {
  const { left, top, height, moduleWidth, modules } = props.layout.barcode
  const parts: string[] = []
  let start = -1
  for (let i = 0; i <= modules.length; i++) {
    const isBar = modules[i] === '1'
    if (isBar && start < 0) start = i
    if (!isBar && start >= 0) {
      const x = left + start * moduleWidth
      const width = (i - start) * moduleWidth
      parts.push(`M${x} ${top}h${width}v${height}h-${width}z`)
      start = -1
    }
  }
  return parts.join('')
})

const barcodeText = computed(() => {
  const { left, top, height, moduleWidth, modules, value } = props.layout.barcode
  return {
    x: left + (modules.length * moduleWidth) / 2,
    y: top + height + BARCODE_TEXT_GAP,
    value,
  }
})
</script>

<template>
  <svg
    class="label-svg"
    :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
    role="img"
    :aria-label="label"
    :font-family="`'${LABEL_FONT_FAMILY}', 'Arial Narrow', sans-serif`"
    font-weight="700"
  >
    <rect :width="WIDTH" :height="HEIGHT" fill="#fff" />
    <text
      v-for="(text, index) in texts"
      :key="index"
      :x="text.left"
      :y="text.baseline"
      :font-size="text.fontHeight"
      :textLength="text.fit ?? undefined"
      :lengthAdjust="text.fit ? 'spacingAndGlyphs' : undefined"
      fill="#000"
    >
      {{ text.text }}
    </text>
    <path :d="barsPath" fill="#000" shape-rendering="crispEdges" />
    <text
      :x="barcodeText.x"
      :y="barcodeText.y"
      :font-size="BARCODE_TEXT_SIZE"
      text-anchor="middle"
      fill="#000"
    >
      {{ barcodeText.value }}
    </text>
  </svg>
</template>
