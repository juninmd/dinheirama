// Regra zero do projeto: o app descreve a leitura do modelo, nunca manda comprar ou vender.
// `buy`/`hold`/`sell` continuam como códigos na API, nos alertas salvos e no comando /alerta.

const SIGNAL_LABEL: Record<string, string> = { buy: 'favorável', hold: 'neutro', sell: 'desfavorável' }

/** Texto do sinal para telas, mensagens e fatos enviados ao LLM. */
export function signalLabel(action: unknown): string {
  return SIGNAL_LABEL[String(action).toLowerCase()] ?? 'sem leitura'
}
