import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { MESES, data, mesAtual, pct, reais } from '../format'

type Linha = { mes: string; tipo: 'entrada' | 'saida'; ordem: number; grupo: string; valor: number }
type Pend = { conta: string; nome: string; pendentes: number; ultimo: string | null }

export default function Painel() {
  const { session, empresa, contas, lojaId, lojas } = useApp()
  const [mes, setMes] = useState(mesAtual())
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [pend, setPend] = useState<Pend[]>([])

  useEffect(() => {
    (async () => {
      const [a, m] = mes.split('-').map(Number)
      const ant = new Date(a, m - 2, 1)
      const iniAnt = `${ant.getFullYear()}-${String(ant.getMonth() + 1).padStart(2, '0')}-01`
      let q = supabase.from('vw_dre_mensal').select('mes, tipo, ordem, grupo, valor').gte('mes', iniAnt).lte('mes', `${mes}-01`)
      if (lojaId) q = q.eq('loja_id', lojaId)
      const { data: d } = await q
      setLinhas((d ?? []) as Linha[])
    })()
  }, [mes, lojaId])

  useEffect(() => {
    (async () => {
      const bancos = contas.filter((c) => c.tipo === 'banco' || c.tipo === 'adquirente')
      const res = await Promise.all(bancos.map(async (c) => {
        const [{ count }, { data: imp }] = await Promise.all([
          supabase.from('extrato_movimentos').select('id', { count: 'exact', head: true }).eq('conta_id', c.id).is('lancamento_id', null).eq('ignorado', false),
          supabase.from('extrato_importacoes').select('fim').eq('conta_id', c.id).order('fim', { ascending: false }).limit(1),
        ])
        return { conta: c.id, nome: c.nome, pendentes: count ?? 0, ultimo: imp?.[0]?.fim ?? null }
      }))
      setPend(res)
    })()
  }, [contas])

  const [a, m] = mes.split('-').map(Number)
  const doMes = linhas.filter((l) => l.mes === `${mes}-01`)
  const doAnterior = linhas.filter((l) => l.mes !== `${mes}-01`)
  const somar = (ls: Linha[], t: string) => ls.filter((l) => l.tipo === t).reduce((s, l) => s + Number(l.valor), 0)
  const rec = somar(doMes, 'entrada'), desp = somar(doMes, 'saida'), res = rec - desp
  const recAnt = somar(doAnterior, 'entrada')
  const variacao = recAnt ? rec / recAnt - 1 : null
  const despGrupos = [...doMes.filter((l) => l.tipo === 'saida').reduce((mp, l) => mp.set(l.grupo, (mp.get(l.grupo) ?? 0) + Number(l.valor)), new Map<string, number>())]
    .sort((x, y) => y[1] - x[1])
  const maior = despGrupos[0]?.[1] ?? 0
  const nome = session?.user.email?.split('@')[0]
  const local = lojaId ? `Loja ${lojas.find((l) => l.id === lojaId)?.nome}` : 'Todas as lojas'

  return (
    <>
      <div className="destaque">
        <div>
          <p className="saudacao">Olá, {nome}</p>
          <h1 className="titulo-grande">{MESES[m - 1]} <span className="suave">{a}</span></h1>
          <p className="suave">{empresa?.nome} · {local}</p>
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês" />
        </div>
        <div className="numeros-mes">
          <div><span className="rotulo">Receitas</span><b className="entrada">{reais(rec)}</b>
            {variacao != null && <span className={`pequeno ${variacao < 0 ? 'saida' : 'entrada'}`}>{variacao >= 0 ? '▲' : '▼'} {pct(Math.abs(variacao))} vs. mês anterior</span>}</div>
          <div><span className="rotulo">Despesas</span><b className="saida">{reais(desp)}</b></div>
          <div><span className="rotulo">Resultado</span><b className={res < 0 ? 'saida' : ''}>{reais(res)}</b><span className="pequeno suave">margem {pct(res / rec)}</span></div>
        </div>
      </div>

      <div className="painel-colunas">
        <section className="bloco">
          <h2>Conciliação</h2>
          <ul className="pendencias">
            {pend.map((p) => (
              <li key={p.conta} className={p.pendentes ? 'tem' : ''}>
                <Link to="/conciliacao"><b>{p.pendentes}</b> pendente(s) em {p.nome}</Link>
                <div className="pequeno suave">Último extrato até {p.ultimo ? data(p.ultimo) : 'nenhum importado'}</div>
              </li>
            ))}
          </ul>
        </section>
        <section className="bloco">
          <h2>Para onde foi o dinheiro</h2>
          {despGrupos.length ? (
            <ul className="barras-grupo">
              {despGrupos.map(([g, v]) => (
                <li key={g}>
                  <div className="barras-rotulo"><span>{g}</span><span>{reais(v)} <span className="suave">· {pct(v / rec)}</span></span></div>
                  <div className="regua"><div className="regua-cheia" style={{ width: `${(v / maior) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="suave">Nenhuma despesa conciliada neste mês.</p>}
        </section>
        <section className="bloco">
          <h2>Atalhos</h2>
          <ul className="atalhos">
            <li><Link to="/conciliacao">Importar e conciliar extratos</Link></li>
            <li><Link to="/dre">Ver o DRE do ano</Link></li>
            <li><Link to="/lancamentos">Lançar caixa em dinheiro</Link></li>
            <li><Link to="/regras">Ajustar regras de categoria</Link></li>
          </ul>
        </section>
      </div>
    </>
  )
}
