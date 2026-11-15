import { useState, type FormEvent } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'

const TIPOS: Record<string, string> = { banco: 'Banco', caixa: 'Caixa', adquirente: 'Maquininha', outro: 'Outro' }

export default function Contas() {
  const { empresa, contas, lojas, grupos, categorias, recarregar } = useApp()
  const [nova, setNova] = useState({ nome: '', grupo: '' })
  const [erro, setErro] = useState('')

  async function salvarCategoria(e: FormEvent) {
    e.preventDefault()
    const g = grupos.find((x) => x.id === nova.grupo)
    if (!nova.nome.trim() || !g) return setErro('Informe o nome e o grupo do DRE.')
    const { error } = await supabase.from('categorias').insert({ empresa_id: empresa!.id, grupo_id: g.id, nome: nova.nome.trim(), tipo: g.tipo })
    if (error) return setErro(error.message)
    setErro('')
    setNova({ nome: '', grupo: nova.grupo })
    recarregar()
  }

  async function mudarLoja(id: string, loja: string) {
    await supabase.from('contas').update({ loja_id: loja || null }).eq('id', id)
    recarregar()
  }

  return (
    <>
      <h1>Contas e categorias</h1>
      <h2>Contas</h2>
      <table>
        <thead><tr><th>Conta</th><th>Tipo</th><th>Loja</th><th>Identificação no OFX</th></tr></thead>
        <tbody>
          {contas.map((c) => (
            <tr key={c.id}>
              <td><b>{c.nome}</b></td>
              <td>{TIPOS[c.tipo] ?? c.tipo}</td>
              <td><select value={c.loja_id ?? ''} onChange={(e) => mudarLoja(c.id, e.target.value)}><option value="">Sem loja</option>{lojas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></td>
              <td className="suave">{c.ofx_acctid ? `banco ${c.ofx_bankid ?? '?'} · conta ${c.ofx_acctid}` : 'reconhecida no primeiro OFX importado'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota" style={{ marginTop: 8 }}>A loja da conta define em qual loja os lançamentos dela aparecem no DRE.</p>

      <h2>Categorias do DRE</h2>
      <form className="linha-novo formulario" onSubmit={salvarCategoria}>
        <label>Nova categoria<input value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></label>
        <label>Grupo<select value={nova.grupo} onChange={(e) => setNova({ ...nova, grupo: e.target.value })}><option value="">—</option>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nome} ({g.tipo === 'entrada' ? 'receita' : 'despesa'})</option>)}</select></label>
        <button className="primario">Adicionar</button>
      </form>
      {erro && <div className="erro">{erro}</div>}
      <div className="grade-grupos">
        {grupos.filter((g) => categorias.some((c) => c.grupo_id === g.id)).map((g) => (
          <div key={g.id} className="cartao">
            <h3>{g.nome} <span className="etiqueta">{g.tipo === 'entrada' ? 'receita' : 'despesa'}</span></h3>
            <ul>{categorias.filter((c) => c.grupo_id === g.id).map((c) => <li key={c.id}>{c.nome}</li>)}</ul>
          </div>
        ))}
      </div>
    </>
  )
}
