import { Fragment, useEffect, useMemo, useState } from 'react'
import { useApp } from '../contexto'
import { supabase } from '../supabase'
import { MESES, pct, reais } from '../format'

type Linha = { mes: string; tipo: 'entrada' | 'saida'; ordem: number; grupo: string; categoria: string; valor: number; loja_id: string | null }

export default function Dre() {
  const { lojaId, lojas } = useApp()
  const anoAtual = new Date().getFullYear()
  const [ano, setAno] = useState(anoAtual)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [abertos, setAbertos] = useState<Set<string>>(new Set())

  useEffect(() => {
    (async () => {
      let q = supabase.from('vw_dre_mensal').select('mes, tipo, ordem, grupo, categoria, valor, loja_id').gte('mes', `${ano}-01-01`).lte('mes', `${ano}-12-31`)
      if (lojaId) q = q.eq('loja_id', lojaId)
      const { data } = await q
      setLinhas((data ?? []) as Linha[])
    })()
  }, [ano, lojaId])

  const meses = MESES.map((_, i) => `${ano}-${String(i + 1).padStart(2, '0')}-01`)
  const soma = (f: (l: Linha) => boolean) => meses.map((m) => linhas.filter((l) => l.mes === m && f(l)).reduce((a, l) => a + Number(l.valor), 0))
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0)
  const receitas = useMemo(() => soma((l) => l.tipo === 'entrada'), [linhas]) // eslint-disable-line react-hooks/exhaustive-deps
  const despesas = useMemo(() => soma((l) => l.tipo === 'saida'), [linhas]) // eslint-disable-line react-hooks/exhaustive-deps
  const resultado = receitas.map((r, i) => r - despesas[i])
  const grupos = (tipo: string) => [...new Map(linhas.filter((l) => l.tipo === tipo).sort((a, b) => a.ordem - b.ordem).map((l) => [l.grupo, l])).keys()]
  const alternar = (k: string) => setAbertos((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })
  const celulas = (v: number[], sinal = 1) => <>{v.map((x, i) => <td key={i} className="num">{x ? reais(x * sinal) : <span className="suave">–</span>}</td>)}<td className="num forte">{reais(total(v) * sinal)}</td></>

  const nomeLoja = lojaId ? `Loja ${lojas.find((l) => l.id === lojaId)?.nome}` : 'Consolidado'

  return (
    <>
      <div className="titulo-acoes">
        <h1>DRE <span className="suave fino">· {nomeLoja}</span></h1>
        <div>
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))} aria-label="Ano">
            {Array.from({ length: anoAtual - 2022 }, (_, i) => anoAtual - i).map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
      </div>

      <div className="cards">
        <div className="cartao kpi"><div className="rotulo">Receitas {ano}</div><div className="valor entrada">{reais(total(receitas))}</div></div>
        <div className="cartao kpi"><div className="rotulo">Despesas {ano}</div><div className="valor saida">{reais(total(despesas))}</div></div>
        <div className="cartao kpi"><div className="rotulo">Resultado {ano}</div><div className={`valor ${total(resultado) < 0 ? 'saida' : ''}`}>{reais(total(resultado))}</div></div>
        <div className="cartao kpi"><div className="rotulo">Margem</div><div className="valor">{pct(total(resultado) / total(receitas))}</div></div>
      </div>

      <div className="rolagem">
        <table className="dre">
          <thead><tr><th>Regime de caixa</th>{MESES.map((m) => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
          <tbody>
            {(['entrada', 'saida'] as const).map((tipo) => (
              <Fragment key={tipo}>
                <tr className="total"><td>{tipo === 'entrada' ? 'Receitas' : 'Despesas'}</td>{celulas(tipo === 'entrada' ? receitas : despesas, tipo === 'entrada' ? 1 : -1)}</tr>
                {grupos(tipo).map((g) => {
                  const k = tipo + g
                  const cats = [...new Set(linhas.filter((l) => l.tipo === tipo && l.grupo === g).map((l) => l.categoria))].sort()
                  return (
                    <Fragment key={k}>
                      <tr className="etapa" onClick={() => alternar(k)}>
                        <td><span className={`seta-linha ${abertos.has(k) ? 'aberta' : ''}`}>▸</span> {g}</td>
                        {celulas(soma((l) => l.tipo === tipo && l.grupo === g), tipo === 'entrada' ? 1 : -1)}
                      </tr>
                      {abertos.has(k) && cats.map((c) => (
                        <tr key={k + c} className="categoria"><td>{c}</td>{celulas(soma((l) => l.tipo === tipo && l.grupo === g && l.categoria === c), tipo === 'entrada' ? 1 : -1)}</tr>
                      ))}
                    </Fragment>
                  )
                })}
              </Fragment>
            ))}
            <tr className="resultado"><td>Resultado</td>{celulas(resultado)}</tr>
            <tr className="margem"><td>Margem</td>{resultado.map((r, i) => <td key={i} className="num">{receitas[i] ? pct(r / receitas[i]) : '–'}</td>)}<td className="num">{pct(total(resultado) / total(receitas))}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="nota">Clique num grupo para ver as categorias. Valores pela data do pagamento (regime de caixa), só lançamentos conciliados ou lançados. Transferências entre contas não entram.</p>
    </>
  )
}
