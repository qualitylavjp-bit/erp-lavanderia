import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider, useApp } from './contexto'
import Layout from './Layout'
import Login from './pages/Login'
import Painel from './pages/Painel'
import Conciliacao from './pages/Conciliacao'
import Lancamentos from './pages/Lancamentos'
import Dre from './pages/Dre'
import Regras from './pages/Regras'
import Contas from './pages/Contas'
import Senha from './pages/Senha'
import './styles.css'

function Rotas() {
  const { session, carregando } = useApp()
  if (carregando) return <div className="centro">Carregando…</div>
  if (!session) return <Login />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Painel />} />
        <Route path="conciliacao" element={<Conciliacao />} />
        <Route path="lancamentos" element={<Lancamentos />} />
        <Route path="dre" element={<Dre />} />
        <Route path="regras" element={<Regras />} />
        <Route path="contas" element={<Contas />} />
        <Route path="senha" element={<Senha />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <Rotas />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
