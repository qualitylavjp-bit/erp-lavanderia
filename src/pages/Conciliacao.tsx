import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { lerArquivoOfx } from '../ofx'
import { data, intervaloMes, mesAtual, reais } from '../format'
import { SelectCategoria, type Regra } from '../componentes'
import { Memoria, historicoDeIgnorados, historicoDeLancamentos, type Sugestao } from '../aprendizado'

type Mov = {
  id: string; conta_id: string; data: string; valor: number; descricao: string | null; documento: string | null
  lancamento_id: string | null; ignorado: boolean
  lancamentos: { tipo: string; categoria_id: string | null; conta_destino_id: string | null; conta_id: string | null } | null
}
type Escolha = { cat: string; trf: string; ign: boolean; regra: string; manual?: boolean }

const ROTULO: Record<string, string> = { alta: 'certeza', media: 'provável', baixa: 'palpite' }

/** Lê tudo de uma consulta, de 1000 em 1000 linhas. */
async function todas<T>(montar: () => any): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; ; i += 1000) {
    const { data: d } = await montar().range(i, i + 999)
    out.push(...((d ?? []) as T[]))
    if (!d || d.length < 1000) return out
  }
}

/** Monta a memória com tudo o que já foi apropriado (lançamentos + linhas ignoradas). */
async function carregarMemoria(): Promise<Memoria> {
  const desde = new Date(); desde.setMonth(desde.getMonth() - 24)
  const [ls, ign] = await Promise.all([
    todas<any>(() => supabase.from('lancamentos').select('descricao, tipo, conta_id, conta_destino_id, categoria_id').eq('status', 'pago').gte('data_pagamento', desde.toISOString().slice(0, 10)).order('id')),
    todas<any>(() => supabase.from('extrato_movimentos').select('descricao, valor, conta_id').eq('ignorado', true).order('id')),
  ])
  return new Memoria([...historicoDeLancamentos(ls), ...historicoDeIgnorados(ign)])
}

export default function Conciliacao() {
  const { empresa, contas, categorias } = useApp()
  const [contaId, setContaId] = useState('')
  const [mes, setMes] = useState(mesAtual())
  const [soPendentes, setSoPendentes] = useState(true)
  const [movs, setMovs] = useState<Mov[]>([])
  const [regras, setRegras] = useState<Regra[]>([])
  const [memoria, setMemoria] = useState<Memoria>(() => new Memoria([]))
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({})
  const [contaArquivo, setContaArquivo] = useState('')
  const [automatico, setAutomatico] = useState(() => localStorage.getItem('apropriarAuto') !== 'nao')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => { if (!contaId && contas.length) setContaId(contas.find((c) => c.tipo === 'banco')?.id ?? contas[0].id) }, [contas, contaId])

  async function carregarRegras(): Promise<Regra[]> {
    const { data: r } = await supabase.from('regras_conciliacao').select('id, padrao, sinal, categoria_id, conta_id').eq('ativo', true).order('prioridade', { ascending: false })
    return (r ?? []) as Regra[]
  }

  const sugestaoDe = (m: Mov): Sugestao | null => memoria.sugerir(m.descricao, Number(m.valor), m.conta_id, regras)
  const escolhaDe = (s: Sugestao | null): Escolha => ({ cat: s?.categoria_id ?? '', trf: s?.transferencia_para ?? '', ign: !!s?.ignorar, regra: '' })

  async function carregar() {
    if (!contaId) return
    const [ini, fim] = intervaloMes(mes)
    let q = supabase.from('extrato_movimentos')
      .select('id, conta_id, data, valor, descricao, documento, lancamento_id, ignorado, lancamentos(tipo, categoria_id, conta_destino_id, conta_id)')
      .eq('conta_id', contaId).gte('data', ini).lte('data', fim).order('data').order('valor')
    if (soPendentes) q = q.is('lancamento_id', null).eq('ignorado', false)
    const { data: m } = await q
    setMovs((m ?? []) as unknown as Mov[])
  }

  // a escolha de cada linha segue a sugestão, até você mexer nela
  useEffect(() => {
    setEscolhas((ant) => {
      const e: Record<string, Escolha> = {}
      for (const x of movs) e[x.id] = ant[x.id]?.manual ? ant[x.id] : escolhaDe(sugestaoDe(x))
      return e
    })
  }, [movs, memoria, regras]) // eslint-disable-line react-hooks/exhaustive-deps

  // ao abrir: regras + memória do histórico
  useEffect(() => {
    (async () => {
      const [rs, mem] = await Promise.all([carregarRegras(), carregarMemoria()])
      setRegras(rs); setMemoria(mem)
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { carregar() }, [contaId, mes, soPendentes]) // eslint-disable-line react-hooks/exhaustive-deps

  const nomeConta = (id: string | null) => contas.find((c) => c.id === id)?.nome ?? '—'
  const nomeCat = (id: string | null) => categorias.find((c) => c.id === id)?.nome ?? '—'
  const pendentes = movs.filter((m) => !m.lancamento_id && !m.ignorado)
  const sugestoes = useMemo(() => new Map(pendentes.map((m) => [m.id, sugestaoDe(m)])), [movs, memoria, regras]) // eslint-disable-line react-hooks/exhaustive-deps
  const altas = pendentes.filter((m) => sugestoes.get(m.id)?.confianca === 'alta')
  const totais = useMemo(() => ({
    entradas: movs.filter((m) => m.valor > 0).reduce((a, m) => a + Number(m.valor), 0),
    saidas: movs.filter((m) => m.valor < 0).reduce((a, m) => a + Number(m.valor), 0),
  }), [movs])

  // ---------- aplicar uma escolha a uma linha (sem recarregar a tela) ----------
  async function aplicar(m: Mov, esc: Escolha): Promise<boolean> {
    if (esc.ign) {
      const { error } = await supabase.from('extrato_movimentos').update({ ignorado: true }).eq('id', m.id)
      return !error
    }
    if (!esc.cat && !esc.trf) return false
    const conta = contas.find((c) => c.id === m.conta_id)
    const saida = m.valor < 0
    const base = {
      empresa_id: empresa!.id, loja_id: conta?.loja_id ?? null, valor: Math.abs(m.valor), data_pagamento: m.data, vencimento: m.data,
      status: 'pago', origem: 'ofx', descricao: m.descricao, numero_documento: m.documento,
    }
    const lanc: Record<string, unknown> = esc.trf
      ? { ...base, tipo: 'transferencia', conta_id: saida ? m.conta_id : esc.trf, conta_destino_id: saida ? esc.trf : m.conta_id }
      : { ...base, tipo: saida ? 'saida' : 'entrada', conta_id: m.conta_id, categoria_id: esc.cat }
    const { data: l, error } = await supabase.from('lancamentos').insert(lanc).select('id').single()
    if (error) { setMsg({ ok: false, texto: error.message }); return false }
    await supabase.from('extrato_movimentos').update({ lancamento_id: l.id }).eq('id', m.id)
    if (esc.regra.trim() && esc.cat) {
      await supabase.from('regras_conciliacao').insert({ empresa_id: empresa!.id, padrao: esc.regra.trim(), sinal: saida ? 'saida' : 'entrada', categoria_id: esc.cat })
    }
    return true
  }

  /** Apropria sozinho tudo o que tem sugestão de alta confiança. */
  async function apropriarAltas(lista: Mov[], mem: Memoria, rs: Regra[]): Promise<number> {
    let n = 0
    for (const m of lista) {
      const s = mem.sugerir(m.descricao, Number(m.valor), m.conta_id, rs)
      if (s?.confianca === 'alta' && await aplicar(m, escolhaDe(s))) n++
    }
    return n
  }

  // ---------- importação ----------
  async function importar(arquivos: FileList | null) {
    if (!arquivos?.length || !empresa) return
    setOcupado(true)
    setMsg(null)
    const resumo: string[] = []
    let erro = false
    const novasLinhas: Mov[] = []
    for (const arq of Array.from(arquivos)) {
      try {
        const ofx = await lerArquivoOfx(arq)
        if (!ofx.movimentos.length) { resumo.push(`${arq.name}: nenhum movimento encontrado`); erro = true; continue }
        const conta = contaArquivo ? contas.find((c) => c.id === contaArquivo) : contas.find((c) => c.ofx_acctid && c.ofx_acctid === ofx.conta)
        if (!conta) { resumo.push(`${arq.name}: conta ${ofx.conta ?? '?'} não reconhecida — escolha a conta em "Conta do arquivo" e importe de novo`); erro = true; continue }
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
          const { data: ins, error: e2 } = await supabase.from('extrato_movimentos').insert(novos.slice(i, i + 500).map((m) => ({
            empresa_id: empresa.id, conta_id: conta.id, importacao_id: imp.id, data: m.data, valor: m.valor,
            descricao: m.descricao, documento: m.documento, fitid: m.fitid,
          }))).select('id, conta_id, data, valor, descricao, documento, lancamento_id, ignorado')
          if (e2) throw e2
          novasLinhas.push(...((ins ?? []) as Mov[]))
        }
        resumo.push(`${arq.name} → ${conta.nome}: ${novos.length} novo(s) de ${ofx.movimentos.length}`)
        setContaId(conta.id)
        if (ofx.fim) setMes(ofx.fim.slice(0, 7))
      } catch (e: any) {
        resumo.push(`${arq.name}: erro — ${e.message ?? e}`); erro = true
      }
    }
    if (automatico && novasLinhas.length) {
      const n = await apropriarAltas(novasLinhas, memoria, regras)
      resumo.push(`${n} apropriado(s) automaticamente; ${novasLinhas.length - n} para revisar`)
    }
    setMsg({ ok: !erro, texto: resumo.join(' · ') })
    setOcupado(false)
    carregar()
  }

  // ---------- ações na tela ----------
  async function conciliar(m: Mov) {
    const esc = escolhas[m.id]
    if (!esc?.cat && !esc?.trf && !esc?.ign) return setMsg({ ok: false, texto: 'Escolha a categoria ou a conta da transferência.' })
    if (await aplicar(m, esc)) {
      if (esc.regra.trim()) setRegras(await carregarRegras())
      carregar()
    }
  }
  async function aplicarAltasNaTela() {
    setOcupado(true)
    const n = await apropriarAltas(altas, memoria, regras)
    setOcupado(false)
    setMsg({ ok: true, texto: `${n} lançamento(s) apropriado(s) pelo histórico.` })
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
  const setEsc = (id: string, p: Partial<Escolha>) => setEscolhas((e) => ({ ...e, [id]: { ...e[id], ...p, manual: true } }))
  const alternarAuto = (v: boolean) => { setAutomatico(v); localStorage.setItem('apropriarAuto', v ? 'sim' : 'nao') }

  return (
    <>
      <div className="titulo-acoes">
        <h1>Conciliação bancária</h1>
        <div>
          <label className="check" title="Ao importar, apropria sozinho o que o histórico mostra com certeza">
            <input type="checkbox" checked={automatico} onChange={(e) => alternarAuto(e.target.checked)} /> Apropriar automaticamente
          </label>
          <select value={contaArquivo} onChange={(e) => setContaArquivo(e.target.value)} title="Use só se o arquivo não for reconhecido">
            <option value="">Conta do arquivo: reconhecer</option>
            {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <label className="botao primario">
            {ocupado ? 'Processando…' : 'Importar extrato OFX'}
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
        <span className="contagem">{pendentes.length} pendente(s) · {[...sugestoes.values()].filter(Boolean).length} com sugestão</span>
        {altas.length > 0 && <button className="primario" disabled={ocupado} onClick={aplicarAltasNaTela}>Apropriar {altas.length} com certeza</button>}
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
            const esc = escolhas[m.id] ?? { cat: '', trf: '', ign: false, regra: '' }
            const s = sugestoes.get(m.id)
            const seguindo = s && esc.cat === (s.categoria_id ?? '') && esc.trf === (s.transferencia_para ?? '') && esc.ign === !!s.ignorar
            return (
              <tr key={m.id} className={seguindo ? `sugerida nivel-${s!.confianca}` : ''}>
                <td>{data(m.data)}</td>
                <td>
                  {m.descricao}
                  {s && <div className="dica-sugestao"><span className={`conf conf-${s.confianca}`}>{ROTULO[s.confianca]}</span> {s.explicacao}</div>}
                </td>
                <td className={`num ${m.valor < 0 ? 'negativo' : 'positivo'}`}>{reais(m.valor)}</td>
                <td>
                  {esc.ign
                    ? <span className="etiqueta">ignorar (outra ponta de transferência)</span>
                    : <SelectCategoria tipo={m.valor < 0 ? 'saida' : 'entrada'} value={esc.cat} onChange={(v) => setEsc(m.id, { cat: v, trf: v ? '' : esc.trf, ign: false })} className={!esc.cat && !esc.trf ? 'pendente' : ''} />}
                </td>
                <td>
                  <select value={esc.trf} onChange={(e) => setEsc(m.id, { trf: e.target.value, cat: e.target.value ? '' : esc.cat, ign: false })}>
                    <option value="">—</option>
                    {contas.filter((c) => c.id !== m.conta_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </td>
                <td><input className="regra" placeholder="trecho da descrição" value={esc.regra} onChange={(e) => setEsc(m.id, { regra: e.target.value })} /></td>
                <td className="acoes-linha">
                  <button className="primario pequeno-btn" onClick={() => conciliar(m)}>{esc.ign ? 'Ignorar' : 'Conciliar'}</button>
                  {esc.ign
                    ? <button className="link" onClick={() => setEsc(m.id, { ign: false })}>categorizar</button>
                    : <button className="link" onClick={() => ignorar(m)} title="Ex.: a outra ponta de uma transferência que já foi lançada">ignorar</button>}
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
      <p className="nota">
        O anil aprende com cada conciliação: quando a mesma descrição já foi apropriada ao menos 2 vezes no mesmo lugar, ela é marcada como <b>certeza</b> e
        apropriada sozinha ao importar. <b>Provável</b> e <b>palpite</b> ficam só sugeridos para você confirmar. Memória atual: {memoria.tamanho} descrição(ões) conhecida(s).
      </p>
    </>
  )
}
