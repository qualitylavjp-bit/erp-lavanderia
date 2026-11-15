import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { lerArquivoOfx } from '../ofx'
import { data, intervaloMes, mesAtual, reais } from '../format'
import { SelectCategoria, sugerir, type Regra } from '../componentes'

type Mov = {
  id: string; conta_id: string; data: string; valor: number; descricao: string | null; documento: string | null
  lancamento_id: string | null; ignorado: boolean
  lancamentos: { tipo: string; categoria_id: string | null; conta_destino_id: string | null; conta_id: string | null } | null
}
type Escolha = { cat: string; trf: string; regra: string }

export default function Conciliacao() {
  const { empresa, contas, categorias } = useApp()
  const [contaId, setContaId] = useState('')
  const [mes, setMes] = useState(mesAtual())
  const [soPendentes, setSoPendentes] = useState(true)
  const [movs, setMovs] = useState<Mov[]>([])
  const [regras, setRegras] = useState<Regra[]>([])
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({})
  const [contaArquivo, setContaArquivo] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => { if (!contaId && contas.length) setContaId(contas.find((c) => c.tipo === 'banco')?.id ?? contas[0].id) }, [contas, contaId])

  async function carregar() {
    if (!contaId) return
    const [ini, fim] = intervaloMes(mes)
    let q = supabase.from('extrato_movimentos')
      .select('id, conta_id, data, valor, descricao, documento, lancamento_id, ignorado, lancamentos(tipo, categoria_id, conta_destino_id, conta_id)')
      .eq('conta_id', contaId).gte('data', ini).lte('data', fim).order('data').order('valor')
    if (soPendentes) q = q.is('lancamento_id', null).eq('ignorado', false)
    const [{ data: m }, { data: r }] = await Promise.all([
      q, supabase.from('regras_conciliacao').select('id, padrao, sinal, categoria_id, conta_id').eq('ativo', true).order('prioridade', { ascending: false }),
    ])
    const lista = (m ?? []) as unknown as Mov[]
    const rs = (r ?? []) as Regra[]
    setMovs(lista)
    setRegras(rs)
    const e: Record<string, Escolha> = {}
    for (const x of lista) e[x.id] = { cat: sugerir(rs, x.descricao ?? '', x.valor, x.conta_id) ?? '', trf: '', regra: '' }
    setEscolhas(e)
  }
  useEffect(() => { carregar() }, [contaId, mes, soPendentes]) // eslint-disable-line react-hooks/exhaustive-deps

  const nomeConta = (id: string | null) => contas.find((c) => c.id === id)?.nome ?? '—'
  const nomeCat = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? '—'
  const pendentes = movs.filter((m) => !m.lancamento_id && !m.ignorado)
  const comSugestao = pendentes.filter((m) => sugerir(regras, m.descricao ?? '', m.valor, m.conta_id))
  const totais = useMemo(() => ({
    entradas: movs.filter((m) => m.valor > 0).reduce((a, m) => a + Number(m.valor), 0),
    saidas: movs.filter((m) => m.valor < 0).reduce((a, m) => a + Number(m.valor), 0),
  }), [movs])

  // ---------- importação ----------
  async function importar(arquivos: FileList | null) {
    if (!arquivos?.length || !empresa) return
    setOcupado(true)
    const resumo: string[] = []
    for (const arq of Array.from(arquivos)) {
      try {
        const ofx = await lerArquivoOfx(arq)
        if (!ofx.movimentos.length) { resumo.push(`${arq.name}: nenhum movimento encontrado`); continue }
        const conta = contaArquivo ? contas.find((c) => c.id === contaArquivo) : contas.find((c) => c.ofx_acctid && c.ofx_acctid === ofx.conta)
        if (!conta) { resumo.push(`${arq.name}: conta ${ofx.conta ?? '?'} não reconhecida — escolha a conta em "Conta do arquivo" e importe de novo`); continue }
        if (!conta.ofx_acctid && ofx.conta) await supabase.from('contas').update({ ofx_acctid: ofx.conta, ofx_bankid: ofx.banco }).eq('id', conta.id)
        const chaves = ofx.movimentos.map((m) => m.fitid)
        const existentes = new Set<string>()
        for (let i = 0; i < chaves.length; i += 200) {
          const { data: d } = await supabase.from('extrato_movimentos').select('fitid').eq('conta_id', conta.id).in('fitid', chaves.slice(i, i + 200))
          d?.forEach((x) => existentes.add(x.fitid))
        }
        const novos = ofx.movimentos.filter((m) => !existentes.has(m.fitid))
        const { data: imp, error } = await supabase.from('extrato_importacoes').insert({
          empresa_id: empresa.id, conta_id: conta.id, arquivo: arq.name, inicio: ofx.inicio, fim: ofx.fim,
          saldo_banco: ofx.saldo, saldo_data: ofx.saldoData, qtd_lidos: ofx.movimentos.length, qtd_novos: novos.length,
        }).select('id').single()
        if (error) throw error
        for (let i = 0; i < novos.length; i += 500) {
          const { error: e2 } = await supabase.from('extrato_movimentos').insert(novos.slice(i, i + 500).map((m) => ({
            empresa_id: empresa.id, conta_id: conta.id, importacao_id: imp.id, data: m.data, valor: m.valor,
            descricao: m.descricao, documento: m.documento, fitid: m.fitid,
          })))
          if (e2) throw e2
        }
        resumo.push(`${arq.name} → ${conta.nome}: ${ofx.movimentos.length} lidos, ${novos.length} novos`)
        setContaId(conta.id)
        if (ofx.fim) setMes(ofx.fim.slice(0, 7))
      } catch (e: any) {
        resumo.push(`${arq.name}: erro — ${e.message ?? e}`)
      }
    }
    setMsg({ ok: !resumo.some((r) => r.includes('erro') || r.includes('não')), texto: resumo.join(' · ') })
    setOcupado(false)
    carregar()
  }

  // ---------- conciliação ----------
  async function conciliar(m: Mov, recarregar = true): Promise<boolean> {
    const esc = escolhas[m.id]
    if (!esc?.cat && !esc?.trf) { setMsg({ ok: false, texto: 'Escolha a categoria ou a conta da transferência.' }); return false }
    const conta = contas.find((c) => c.id === m.conta_id)
    const base = {
      empresa_id: empresa!.id, loja_id: conta?.loja_id ?? null, valor: Math.abs(m.valor), data_pagamento: m.data, vencimento: m.data,
      status: 'pago', origem: 'ofx', descricao: m.descricao, numero_documento: m.documento,
    }
    const saida = m.valor < 0
    const lanc: Record<string, unknown> = esc.trf
      ? { ...base, tipo: 'transferencia', conta_id: saida ? m.conta_id : esc.trf, conta_destino_id: saida ? esc.trf : m.conta_id }
      : { ...base, tipo: saida ? 'saida' : 'entrada', conta_id: m.conta_id, categoria_id: esc.cat }
    const { data: l, error } = await supabase.from('lancamentos').insert(lanc).select('id').single()
    if (error) { setMsg({ ok: false, texto: error.message }); return false }
    await supabase.from('extrato_movimentos').update({ lancamento_id: l.id }).eq('id', m.id)
    if (esc.regra.trim() && esc.cat) {
      await supabase.from('regras_conciliacao').insert({ empresa_id: empresa!.id, padrao: esc.regra.trim(), sinal: saida ? 'saida' : 'entrada', categoria_id: esc.cat })
    }
    if (recarregar) carregar()
    return true
  }
  async function conciliarSugeridos() {
    setOcupado(true)
    let n = 0
    for (const m of comSugestao) if (await conciliar(m, false)) n++
    setOcupado(false)
    setMsg({ ok: true, texto: `${n} movimento(s) conciliado(s) pelas regras.` })
    carregar()
  }
  async function ignorar(m: Mov) { await supabase.from('extrato_movimentos').update({ ignorado: true }).eq('id', m.id); carregar() }
  async function desfazer(m: Mov) {
    if (m.lancamento_id) {
      await supabase.from('extrato_movimentos').update({ lancamento_id: null }).eq('id', m.id)
      await supabase.from('lancamentos').delete().eq('id', m.lancamento_id)
    } else await supabase.from('extrato_movimentos').update({ ignorado: false }).eq('id', m.id)
    carregar()
  }
  const setEsc = (id: string, p: Partial<Escolha>) => setEscolhas((e) => ({ ...e, [id]: { ...e[id], ...p } }))

  return (
    <>
      <div className="titulo-acoes">
        <h1>Conciliação bancária</h1>
        <div>
          <select value={contaArquivo} onChange={(e) => setContaArquivo(e.target.value)} title="Use só se o arquivo não for reconhecido">
            <option value="">Conta do arquivo: reconhecer</option>
            {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <label className="botao primario">
            {ocupado ? 'Importando…' : 'Importar extrato OFX'}
            <input type="file" accept=".ofx,.OFX" multiple hidden disabled={ocupado} onChange={(e) => { importar(e.target.files); e.target.value = '' }} />
          </label>
        </div>
      </div>
      {msg && <div className={msg.ok ? 'sucesso' : 'erro'} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      <div className="barra">
        <select value={contaId} onChange={(e) => setContaId(e.target.value)} aria-label="Conta">
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" />
        <div className="abas">
          <button className={soPendentes ? 'ativo' : ''} onClick={() => setSoPendentes(true)}>Pendentes</button>
          <button className={!soPendentes ? 'ativo' : ''} onClick={() => setSoPendentes(false)}>Todos</button>
        </div>
        <span className="contagem">{pendentes.length} pendente(s) · {comSugestao.length} com sugestão</span>
        {comSugestao.length > 0 && <button className="primario" disabled={ocupado} onClick={conciliarSugeridos}>Conciliar {comSugestao.length} sugerido(s)</button>}
      </div>

      <table className="compacta">
        <thead>
          <tr><th>Data</th><th>Descrição no banco</th><th className="num">Valor</th><th>Categoria</th><th>Ou transferência para</th><th>Lembrar como regra</th><th /></tr>
        </thead>
        <tbody>
          {movs.map((m) => {
            if (m.lancamento_id || m.ignorado) {
              const l = m.lancamentos
              const destino = l?.tipo === 'transferencia' ? `Transferência ${m.valor < 0 ? '→ ' + nomeConta(l.conta_destino_id) : '← ' + nomeConta(l.conta_id)}` : nomeCat(l?.categoria_id ?? null)
              return (
                <tr key={m.id} className="feito">
                  <td>{data(m.data)}</td><td>{m.descricao}</td>
                  <td className={`num ${m.valor < 0 ? 'negativo' : 'positivo'}`}>{reais(m.valor)}</td>
                  <td colSpan={3}>{m.ignorado ? <span className="etiqueta">ignorado</span> : <><span className="etiqueta pago">conciliado</span> {destino}</>}</td>
                  <td className="acoes-linha"><button className="link" onClick={() => desfazer(m)}>desfazer</button></td>
                </tr>
              )
            }
            const esc = escolhas[m.id] ?? { cat: '', trf: '', regra: '' }
            const sugerida = !!sugerir(regras, m.descricao ?? '', m.valor, m.conta_id) && esc.cat === sugerir(regras, m.descricao ?? '', m.valor, m.conta_id)
            return (
              <tr key={m.id} className={sugerida ? 'sugerida' : ''}>
                <td>{data(m.data)}</td>
                <td>{m.descricao}</td>
                <td className={`num ${m.valor < 0 ? 'negativo' : 'positivo'}`}>{reais(m.valor)}</td>
                <td><SelectCategoria tipo={m.valor < 0 ? 'saida' : 'entrada'} value={esc.cat} onChange={(v) => setEsc(m.id, { cat: v, trf: v ? '' : esc.trf })} className={!esc.cat && !esc.trf ? 'pendente' : ''} /></td>
                <td>
                  <select value={esc.trf} onChange={(e) => setEsc(m.id, { trf: e.target.value, cat: e.target.value ? '' : esc.cat })}>
                    <option value="">—</option>
                    {contas.filter((c) => c.id !== m.conta_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </td>
                <td><input className="regra" placeholder="trecho da descrição" value={esc.regra} onChange={(e) => setEsc(m.id, { regra: e.target.value })} /></td>
                <td className="acoes-linha">
                  <button className="primario pequeno-btn" onClick={() => conciliar(m)}>Conciliar</button>
                  <button className="link" onClick={() => ignorar(m)} title="Ex.: a outra ponta de uma transferência que já foi lançada">ignorar</button>
                </td>
              </tr>
            )
          })}
          {!movs.length && <tr><td colSpan={7} className="suave vazio-linha">{soPendentes ? 'Nada pendente nesta conta e mês.' : 'Nenhum movimento importado nesta conta e mês.'}</td></tr>}
        </tbody>
        {movs.length > 0 && (
          <tfoot><tr className="total"><td colSpan={2}>Entradas {reais(totais.entradas)} · Saídas {reais(totais.saidas)}</td><td className="num">{reais(totais.entradas + totais.saidas)}</td><td colSpan={4} /></tr></tfoot>
        )}
      </table>
      <p className="nota">Linhas em destaque já vêm com a categoria sugerida por uma regra. Para criar uma regra, escreva um trecho da descrição em "Lembrar como regra" antes de conciliar.</p>
    </>
  )
}
