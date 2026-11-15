import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useApp } from './contexto'
import { supabase } from './supabase'
import Marca, { Gota } from './Marca'

const MENU: { grupo: string; itens: [string, string][] }[] = [
  { grupo: '', itens: [['/', 'Painel']] },
  { grupo: 'Financeiro', itens: [['/conciliacao', 'Conciliação bancária'], ['/lancamentos', 'Lançamentos'], ['/dre', 'DRE']] },
  { grupo: 'Configurações', itens: [['/regras', 'Regras'], ['/contas', 'Contas e categorias']] },
]

export default function Layout() {
  const { session, empresa, lojas, lojaId, setLojaId, carregando } = useApp()
  const local = useLocation()
  const nav = useRef<HTMLElement>(null)
  const [gota, setGota] = useState<number | null>(null)
  const [aberto, setAberto] = useState(false)
  const grupoDaRota = (rota: string) => MENU.find((g) => g.grupo && g.itens.some(([to]) => to !== '/' && (rota === to || rota.startsWith(to + '/'))))?.grupo ?? ''
  const [grupoAberto, setGrupoAberto] = useState(() => grupoDaRota(local.pathname) || 'Financeiro')

  useLayoutEffect(() => {
    const g = grupoDaRota(local.pathname)
    if (g) setGrupoAberto(g)
    setAberto(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local.pathname])

  // a gota de anil escorre pelo fio até o item ativo; com o grupo fechado, para no nome do grupo
  useLayoutEffect(() => {
    const medir = () => {
      const alvo = nav.current?.querySelector<HTMLElement>('a.active') ?? nav.current?.querySelector<HTMLElement>('.grupo.contem-ativo > .grupo-menu')
      setGota(alvo ? alvo.offsetTop + (alvo.offsetHeight - 20) / 2 : null)
    }
    medir()
    // a fonte carrega depois e muda a altura dos itens: mede de novo
    document.fonts?.ready.then(medir)
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [local.pathname, grupoAberto])

  return (
    <div className={`app ${aberto ? 'menu-aberto' : ''}`}>
      <aside className="menu" aria-label="Menu principal">
        <div className="menu-topo"><Marca /></div>
        <nav ref={nav}>
          <div className="fio" style={{ height: gota ?? 0 }} aria-hidden="true" />
          {gota != null && <Gota className="gota-menu" tamanho={20} style={{ transform: `translateY(${gota}px)` }} />}
          {MENU.map((g) => {
            const aberta = !g.grupo || grupoAberto === g.grupo
            const ativo = g.grupo && grupoDaRota(local.pathname) === g.grupo
            return (
              <div key={g.grupo || 'inicio'} className={`grupo ${aberta ? 'aberta' : ''} ${ativo && !aberta ? 'contem-ativo' : ''}`}>
                {g.grupo && (
                  <button className="grupo-menu" aria-expanded={aberta} onClick={() => setGrupoAberto(aberta ? '' : g.grupo)}>
                    {g.grupo}
                    <svg className="seta" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l3.5 3L3 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                )}
                {aberta && <div className={g.grupo ? 'subitens' : ''}>{g.itens.map(([to, nome]) => <NavLink key={to} to={to} end={to === '/'}>{nome}</NavLink>)}</div>}
              </div>
            )
          })}
        </nav>
        <div className="usuario">
          <div className="email" title={session?.user.email}>{session?.user.email}</div>
          <NavLink to="/senha" className="link">Alterar senha</NavLink>
          <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </aside>
      <div className="fundo-menu" onClick={() => setAberto(false)} />
      <main>
        <header className="topo">
          <button className="abrir-menu" onClick={() => setAberto(true)} aria-label="Abrir menu">
            <span /><span /><span />
          </button>
          <label className="seletor-loja">
            <span className="empresa-atual">{empresa?.nome ?? 'Lavanderia'}</span>
            <select value={lojaId} onChange={(e) => setLojaId(e.target.value)} aria-label="Loja">
              <option value="">Todas as lojas</option>
              {lojas.map((l) => <option key={l.id} value={l.id}>Loja {l.nome}</option>)}
            </select>
          </label>
        </header>
        <section className="conteudo">
          {!empresa && !carregando ? (
            <div className="aviso">Seu usuário ainda não tem acesso à empresa. Peça ao administrador para liberar o acesso.</div>
          ) : empresa ? <Outlet /> : <p className="suave">Carregando…</p>}
        </section>
      </main>
    </div>
  )
}
