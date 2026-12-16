<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Printer } from 'lucide-vue-next'
import type { PrintSummaryItem } from '../types'

/**
 * Confirmação depois da janela de impressão. O navegador não informa se a pessoa
 * imprimiu ou cancelou, então a caixa pergunta em vez de afirmar.
 */
const props = defineProps<{
  open: boolean
  items: PrintSummaryItem[]
  printedAt: Date | null
}>()

const emit = defineEmits<{ done: []; reprint: []; close: [] }>()
const doneButton = ref<HTMLButtonElement | null>(null)

const total = computed(() => props.items.reduce((sum, item) => sum + item.quantity, 0))
const when = computed(() =>
  props.printedAt
    ? new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(props.printedAt)
        .replace(',', ' às')
    : '',
)

watch(
  () => props.open,
  async (open) => {
    if (open) {
      await nextTick()
      doneButton.value?.focus()
    }
  },
)
</script>

<template>
  <div
    v-if="open"
    class="dialog-backdrop soft"
    @click.self="emit('close')"
    @keydown.esc="emit('close')"
  >
    <div
      class="dialog panel print-summary"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-summary-title"
    >
      <div class="print-summary-head">
        <div class="print-summary-icon"><Printer :size="18" /></div>
        <div>
          <h2 id="print-summary-title">Etiquetas enviadas para a impressora</h2>
          <p class="muted">
            {{ total }} {{ total === 1 ? 'etiqueta' : 'etiquetas' }} · {{ items.length }}
            {{ items.length === 1 ? 'produto' : 'produtos' }} · {{ when }}
          </p>
        </div>
      </div>
      <ul class="print-summary-list">
        <li v-for="item in items" :key="item.name">
          <span>{{ item.name }}</span><strong>× {{ item.quantity }}</strong>
        </li>
      </ul>
      <p class="print-summary-question">As etiquetas saíram certas?</p>
      <div class="form-actions">
        <button type="button" class="secondary-btn" @click="emit('reprint')">
          Imprimir de novo
        </button>
        <button ref="doneButton" type="button" class="primary-btn" @click="emit('done')">
          Sim, concluir
        </button>
      </div>
    </div>
  </div>
</template>
