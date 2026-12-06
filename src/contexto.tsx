import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type Empresa = { id: string; nome: string; papel: string }
export type Loja = { id: string; nome: string }
export type Conta = { id: string; nome: string; tipo: string; loja_id: string | null; ofx_acctid: string | null; ofx_bankid: string | null }
export type Grupo = { id: string; nome: string; tipo: 'entrada' | 'saida'; ordem: number }
export type Categoria = { id: string; nome: string; tipo: 'entrada' | 'saida'; grupo_id: string }

type Ctx = {
  session: Session | null
  carregando: boolean
  empresa: Empresa | null
  lojas: Loja[]
  contas: Conta[]
  grupos: Grupo[]
  categorias: Categoria[]
  lojaId: string            // '' = todas as lojas
  setLojaId: (id: string) => void
  recarregar: () => void
}

const Contexto = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(Contexto)

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [empresa, setEmpresa] = useState<Empresa | null>(null)
  const [lojas, setLojas] = useState<Loja[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [versao, setVersao] = useState(0)
  const [lojaId, setLojaIdState] = useState<string>(() => localStorage.getItem('lojaId') ?? '')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((evento, s) => {
      if (evento === 'PASSWORD_RECOVERY') sessionStorage.setItem('recuperacao', '1')
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      setEmpresa(null)
      return
    }
    ;(async () => {
      const { data: m } = await supabase.from('membros').select('papel, empresas(id, nome)').eq('user_id', session.user.id).limit(1)
      const e = m?.[0] as any
      if (!e) return setEmpresa(null)
      const emp = { id: e.empresas.id, nome: e.empresas.nome, papel: e.papel }
      setEmpresa(emp)
      const [l, c, g, k] = await Promise.all([
        supabase.from('lojas').select('id, nome').eq('empresa_id', emp.id).eq('ativo', true).order('nome'),
        supabase.from('contas').select('id, nome, tipo, loja_id, ofx_acctid, ofx_bankid').eq('empresa_id', emp.id).eq('ativo', true).order('nome'),
        supabase.from('grupos_dre').select('id, nome, tipo, ordem').eq('empresa_id', emp.id).order('ordem'),
        supabase.from('categorias').select('id, nome, tipo, grupo_id').eq('empresa_id', emp.id).eq('ativo', true).order('nome'),
      ])
      setLojas(l.data ?? [])
      setContas(c.data ?? [])
      setGrupos((g.data ?? []) as Grupo[])
      setCategorias((k.data ?? []) as Categoria[])
    })()
  }, [session, versao])

  const setLojaId = (id: string) => {
    localStorage.setItem('lojaId', id)
    setLojaIdState(id)
  }

  return (
    <Contexto.Provider value={{ session, carregando, empresa, lojas, contas, grupos, categorias, lojaId, setLojaId, recarregar: () => setVersao((v) => v + 1) }}>
      {children}
    </Contexto.Provider>
  )
}
