import { useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { Gota } from '../Marca'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setErro('E-mail ou senha incorretos. Confira e tente de novo.')
    setEnviando(false)
  }

  return (
    <div className="tela-entrada">
      <section className="entrada-marca" aria-hidden="true">
        <div className="anil-cena">
          <div className="anil-fio" />
          <Gota className="anil-gota" tamanho={56} />
          <div className="anil-agua"><span /><span /><span /></div>
        </div>
        <div className="entrada-texto">
          <div className="nome-marca gigante">anil</div>
          <p>Do extrato ao resultado, tudo às claras.</p>
        </div>
      </section>
      <section className="entrada-form">
        <form onSubmit={entrar}>
          <h1>Entrar</h1>
          <label>
            E-mail
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="email" />
          </label>
          <label>
            Senha
            <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoComplete="current-password" />
          </label>
          {erro && <div className="erro" role="alert">{erro}</div>}
          <button className="primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
          <p className="suave pequeno">Acesso liberado pelo administrador da Lavanda Prime.</p>
        </form>
      </section>
    </div>
  )
}
