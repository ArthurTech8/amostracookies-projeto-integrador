/** Fuso usado para decidir que dia é "hoje" nas regras do negócio, independente do fuso do servidor. */
export const BUSINESS_TIME_ZONE = 'America/Sao_Paulo';

// O locale en-CA escreve a data como AAAA-MM-DD, o mesmo formato das colunas `date`.
const isoDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Data atual em São Paulo (`AAAA-MM-DD`). */
export function businessToday(now: Date = new Date()): string {
  return isoDate.format(now);
}
