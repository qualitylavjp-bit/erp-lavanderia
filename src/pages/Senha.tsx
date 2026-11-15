import { useState, type FormEvent } from 'react'
import { supabase } from '../supabase'

export default function Senha() {
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (senha.length < 8) return setMsg({ ok: false, texto: 'Use pelo menos 8 caracteres.' })
    if (senha !== confirma) return setMsg({ ok: false, texto: 'As senhas não conferem.' })
    const { error } = await supabase.auth.updateUser({ password: senha })
    setMsg(error ? { ok: false, texto: 'Não foi possível trocar: ' + error.message } : { ok: true, texto: 'Senha alterada.' })
    if (!error) { setSenha(''); setConfirma('') }
  }

  return (
    <>
      <h1>Alterar senha</h1>
      <form className="cartao login" onSubmit={salvar}>
        <label>Nova senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        <label>Repita a nova senha<input type="password" value={confirma} onChange={(e) => setConfirma(e.target.value)} required /></label>
        {msg && <div className={msg.ok ? 'sucesso' : 'erro'}>{msg.texto}</div>}
        <button className="primario">Salvar</button>
      </form>
    </>
  )
}
