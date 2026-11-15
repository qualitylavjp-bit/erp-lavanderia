import { useApp } from './contexto'

/** Lista de categorias agrupada pelos grupos do DRE. */
export function SelectCategoria({ tipo, value, onChange, vazio = '— categoria —', className }: {
  tipo?: 'entrada' | 'saida'; value: string; onChange: (v: string) => void; vazio?: string; className?: string
}) {
  const { grupos, categorias } = useApp()
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">{vazio}</option>
      {grupos.filter((g) => !tipo || g.tipo === tipo).map((g) => {
        const cs = categorias.filter((c) => c.grupo_id === g.id)
        if (!cs.length) return null
        return (
          <optgroup key={g.id} label={tipo ? g.nome : `${g.nome} (${g.tipo === 'entrada' ? 'receita' : 'despesa'})`}>
            {cs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </optgroup>
        )
      })}
    </select>
  )
}

export type Regra = { id: string; padrao: string; sinal: 'entrada' | 'saida' | null; categoria_id: string; conta_id: string | null }

/** Primeira regra cujo texto aparece na descrição do extrato. */
export function sugerir(regras: Regra[], descricao: string, valor: number, contaId: string): string | null {
  const sinal = valor >= 0 ? 'entrada' : 'saida'
  const d = descricao.toLowerCase()
  return regras.find((r) => (!r.sinal || r.sinal === sinal) && (!r.conta_id || r.conta_id === contaId) && d.includes(r.padrao.toLowerCase()))?.categoria_id ?? null
}
