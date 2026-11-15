import type React from 'react'

/** Gota de anil, o símbolo do anil. */
export function Gota({ className = '', tamanho = 22, style }: { className?: string; tamanho?: number; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} width={tamanho * 0.72} height={tamanho} viewBox="0 0 18 25" aria-hidden="true">
      <path d="M9 0C9 0 0 10.4 0 15.9a9 9 0 0 0 18 0C18 10.4 9 0 9 0z" fill="var(--lavanda)" />
      <path d="M9 0C9 0 18 10.4 18 15.9A9 9 0 0 1 9 24.9z" fill="var(--lavanda-sombra)" />
      <ellipse cx="5.4" cy="15.6" rx="1.5" ry="2.9" fill="#fff" opacity=".5" />
    </svg>
  )
}

/** Logotipo: a gota + o nome. */
export default function Marca({ grande = false }: { grande?: boolean }) {
  return (
    <span className={`logotipo ${grande ? 'grande' : ''}`}>
      <Gota tamanho={grande ? 44 : 22} />
      <span className="nome-marca">anil</span>
    </span>
  )
}
