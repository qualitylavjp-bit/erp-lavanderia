import { useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { data, intervaloMes, mesAtual, reais } from '../format'
import { SelectCategoria } from '../componentes'

type Lanc = { id: string; tipo: string; conta_id: string | null; conta_destino_id: string | null; categoria_id: string | null; descricao: string | null; valor: number; data_pagamento: string; origem: string; loja_id: string | null }

export default function Lancamentos() {
  const { empresa, contas, categorias, lojaId } = useApp()
  const [mes, setMes] = useState(mesAtual())
  const [contaId, setContaId] = useState('')
  const [catId, setCatId] = useState('')
  const [lista, setLista] = useState<Lanc[]>([])
  const [novo, setNovo] = useState(false)
  const [f, setF] = useState({ data: new Date().toISOString().slice(0, 10), tipo: 'saida', conta: '', categoria: '', valor: '', descricao: '' })
  const [erro, setErro] = useState('')

  async function carregar() {
    const [ini, fim] = intervaloMes(mes)
    let q = supabase.from('lancamentos').select('id, tipo, conta_id, conta_destino_id, categoria_id, descricao, valor, data_pagamento, origem, loja_id')
      .gte('data_pagamento', ini).lte('data_pagamento', fim).neq('status', 'cancelado').order('data_pagamento').order('created_at')
    if (contaId) q = q.or(`conta_id.eq.${contaId},conta_destino_id.eq.${contaId}`)
    if (catId) q = q.eq('categoria_id', catId)
    if (lojaId) q = q.eq('loja_id', lojaId)
    const { data: d } = await q
    setLista((d ?? []) as Lanc[])
  }
  useEffect(() => { carregar() }, [mes, contaId, catId, lojaId]) // eslint-disable-line react-hooks/exhaustive-deps

  const nomeConta = (id: string | null) => contas.find((c) => c.id === id)?.nome ?? '—'
  const nomeCat = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? '—'
  const entradas = lista.filter((l) => l.tipo === 'entrada').reduce((a, l) => a + Number(l.valor), 0)
  const saidas = lista.filter((l) => l.tipo === 'saida').reduce((a, l) => a + Number(l.valor), 0)

  async function excluir(l: Lanc) {
    if (!window.confirm('Excluir este lançamento? Se veio de um extrato, a linha volta para pendente na conciliação.')) return
    await supabase.from('extrato_movimentos').update({ lancamento_id: null }).eq('lancamento_id', l.id)
    await supabase.from('lancamentos').delete().eq('id', l.id)
    carregar()
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const valor = Number(f.valor.replace(/\./g, '').replace(',', '.'))
    if (!f.conta || !f.categoria || !(valor > 0)) return setErro('Preencha conta, categoria e um valor maior que zero.')
    const conta = contas.find((c) => c.id === f.conta)
    const { error } = await supabase.from('lancamentos').insert({
      empresa_id: empresa!.id, loja_id: conta?.loja_id ?? null, tipo: f.tipo, conta_id: f.conta, categoria_id: f.categoria,
      valor, data_pagamento: f.data, vencimento: f.data, status: 'pago', origem: 'manual', descricao: f.descricao || null,
    })
    if (error) return setErro(error.message)
    setF({ ...f, valor: '', descricao: '' })
    setNovo(false)
    carregar()
  }

  return (
    <>
      <div className="titulo-acoes">
        <h1>Lançamentos</h1>
        <div><button className="primario" onClick={() => setNovo(!novo)}>{novo ? 'Fechar' : 'Novo lançamento'}</button></div>
      </div>

      {novo && (
        <form className="cartao formulario" onSubmit={salvar}>
          <p className="suave pequeno" style={{ marginTop: 0 }}>Para movimentos sem extrato, como o caixa em dinheiro. Os do banco entram pela conciliação.</p>
          <div className="grade">
            <label>Data<input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} required /></label>
            <label>Tipo<select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value, categoria: '' })}><option value="saida">Despesa</option><option value="entrada">Receita</option></select></label>
            <label>Conta<select value={f.conta} onChange={(e) => setF({ ...f, conta: e.target.value })}><option value="">—</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
            <label>Categoria<SelectCategoria tipo={f.tipo as 'entrada' | 'saida'} value={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} /></label>
            <label>Valor (R$)<input inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="0,00" required /></label>
            <label className="largo">Descrição<input value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
          </div>
          {erro && <div className="erro" style={{ marginTop: 12 }}>{erro}</div>}
          <div className="acoes"><button className="primario">Salvar lançamento</button></div>
        </form>
      )}

      <div className="barra">
        <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" />
        <select value={contaId} onChange={(e) => setContaId(e.target.value)} aria-label="Conta"><option value="">Todas as contas</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
        <SelectCategoria value={catId} onChange={setCatId} vazio="Todas as categorias" />
        <span className="contagem">{lista.length} lançamento(s)</span>
      </div>

      <div className="cards">
        <div className="cartao kpi"><div className="rotulo">Receitas</div><div className="valor entrada">{reais(entradas)}</div></div>
        <div className="cartao kpi"><div className="rotulo">Despesas</div><div className="valor saida">{reais(saidas)}</div></div>
        <div className="cartao kpi"><div className="rotulo">Saldo do período</div><div className="valor">{reais(entradas - saidas)}</div></div>
      </div>

      <table>
        <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th className="num">Valor</th><th>Origem</th><th /></tr></thead>
        <tbody>
          {lista.map((l) => (
            <tr key={l.id}>
              <td>{data(l.data_pagamento)}</td>
              <td>{l.descricao ?? '—'}</td>
              <td>{l.tipo === 'transferencia' ? <span className="suave">Transferência → {nomeConta(l.conta_destino_id)}</span> : nomeCat(l.categoria_id)}</td>
              <td>{nomeConta(l.conta_id)}</td>
              <td className={`num ${l.tipo === 'saida' ? 'negativo' : l.tipo === 'entrada' ? 'positivo' : ''}`}>{reais(l.tipo === 'saida' ? -l.valor : l.valor)}</td>
              <td><span className="etiqueta">{l.origem === 'ofx' ? 'extrato' : l.origem}</span></td>
              <td className="acoes-linha"><button className="link perigo" onClick={() => excluir(l)}>excluir</button></td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={7} className="suave vazio-linha">Nenhum lançamento com esses filtros.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
