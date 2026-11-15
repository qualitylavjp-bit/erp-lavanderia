import { useEffect, useState, type FormEvent } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { SelectCategoria, type Regra } from '../componentes'

export default function Regras() {
  const { empresa, categorias, contas } = useApp()
  const [regras, setRegras] = useState<Regra[]>([])
  const [f, setF] = useState({ padrao: '', sinal: 'saida', categoria: '', conta: '' })
  const [erro, setErro] = useState('')

  async function carregar() {
    const { data } = await supabase.from('regras_conciliacao').select('id, padrao, sinal, categoria_id, conta_id').eq('ativo', true).order('padrao')
    setRegras((data ?? []) as Regra[])
  }
  useEffect(() => { carregar() }, [])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!f.padrao.trim() || !f.categoria) return setErro('Preencha o texto e a categoria.')
    const { error } = await supabase.from('regras_conciliacao').insert({ empresa_id: empresa!.id, padrao: f.padrao.trim(), sinal: f.sinal || null, categoria_id: f.categoria, conta_id: f.conta || null })
    if (error) return setErro(error.message)
    setErro('')
    setF({ ...f, padrao: '', categoria: '' })
    carregar()
  }
  async function excluir(id: string) { await supabase.from('regras_conciliacao').delete().eq('id', id); carregar() }

  return (
    <>
      <h1>Regras de conciliação</h1>
      <p className="suave" style={{ marginTop: -6 }}>Quando a descrição do extrato contém o texto, a conciliação já sugere a categoria. Ex.: "Indice Construcoes" → Aluguel do imóvel.</p>
      <form className="cartao formulario" onSubmit={salvar}>
        <div className="grade">
          <label className="largo">Texto contido na descrição<input value={f.padrao} onChange={(e) => setF({ ...f, padrao: e.target.value })} placeholder="ex.: Indice Construcoes" /></label>
          <label>Sinal<select value={f.sinal} onChange={(e) => setF({ ...f, sinal: e.target.value, categoria: '' })}><option value="saida">Saída</option><option value="entrada">Entrada</option></select></label>
          <label>Categoria<SelectCategoria tipo={f.sinal as 'entrada' | 'saida'} value={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} /></label>
          <label>Só na conta<select value={f.conta} onChange={(e) => setF({ ...f, conta: e.target.value })}><option value="">Qualquer conta</option>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
        </div>
        {erro && <div className="erro" style={{ marginTop: 12 }}>{erro}</div>}
        <div className="acoes"><button className="primario">Adicionar regra</button></div>
      </form>
      <table>
        <thead><tr><th>Texto</th><th>Sinal</th><th>Categoria</th><th>Conta</th><th /></tr></thead>
        <tbody>
          {regras.map((r) => (
            <tr key={r.id}>
              <td><b>{r.padrao}</b></td>
              <td>{r.sinal === 'entrada' ? 'Entrada' : r.sinal === 'saida' ? 'Saída' : 'Qualquer'}</td>
              <td>{categorias.find((c) => c.id === r.categoria_id)?.nome}</td>
              <td>{contas.find((c) => c.id === r.conta_id)?.nome ?? <span className="suave">qualquer</span>}</td>
              <td className="acoes-linha"><button className="link perigo" onClick={() => excluir(r.id)}>excluir</button></td>
            </tr>
          ))}
          {!regras.length && <tr><td colSpan={5} className="suave vazio-linha">Nenhuma regra ainda. Elas também podem ser criadas na própria conciliação.</td></tr>}
        </tbody>
      </table>
    </>
  )
}
