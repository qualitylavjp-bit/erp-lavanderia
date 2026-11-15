const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const reais = (v: number | string | null | undefined) => brl.format(Number(v ?? 0))
export const data = (v: string | null | undefined) =>
  v ? new Date(v + 'T12:00:00').toLocaleDateString('pt-BR') : '—'
export const pct = (v: number) => (isFinite(v) ? (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '–')

/** 'AAAA-MM' do mês atual */
export const mesAtual = () => new Date().toISOString().slice(0, 7)
/** primeiro e último dia de um 'AAAA-MM' */
export function intervaloMes(mes: string): [string, string] {
  const [a, m] = mes.split('-').map(Number)
  const fim = new Date(a, m, 0).getDate()
  return [`${mes}-01`, `${mes}-${String(fim).padStart(2, '0')}`]
}
export const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
