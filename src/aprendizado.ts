/**
 * Apropriação automática: aprende com os lançamentos já feitos.
 *
 * A maior parte do extrato se repete todo mês (aluguel, salários, Simples, royalties,
 * recebimentos de cartão). A descrição do banco muda pouco — o que muda são datas,
 * números de documento e códigos. Então a descrição é reduzida a uma "chave" só com
 * as palavras, e cada chave guarda para onde ela foi apropriada nas vezes anteriores.
 */

export type Destino = { categoria_id: string | null; transferencia_para: string | null; ignorar?: boolean }
export type Confianca = 'alta' | 'media' | 'baixa'
export type Sugestao = Destino & { confianca: Confianca; origem: 'regra' | 'historico'; vezes: number; explicacao: string }

/** Um lançamento antigo, visto pela conta do extrato que está sendo conciliado. */
export type Historico = { descricao: string | null; sinal: 'entrada' | 'saida'; conta_id: string } & Destino

export type RegraSimples = { padrao: string; sinal: 'entrada' | 'saida' | null; categoria_id: string; conta_id: string | null }

// palavras que não ajudam a distinguir um lançamento de outro
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'para', 'p', 'ltda', 'me', 'epp', 'eireli', 'sa', 'cp', 'doc', 'nr', 'no', 'n'])

/** "Pix enviado: \"Cp :00360305-Simone Ferreira da Silva\"" → "pix enviado simone ferreira silva" */
export function chave(descricao: string | null | undefined): string {
  return palavras(descricao).join(' ')
}

export function palavras(descricao: string | null | undefined): string[] {
  return (descricao ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // sem acento
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((p) => p.length > 1 && !/\d/.test(p) && !VAZIAS.has(p))  // fora números, códigos e conectivos
}

function semelhanca(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const A = new Set(a), B = new Set(b)
  let comum = 0
  for (const p of A) if (B.has(p)) comum++
  return comum / (A.size + B.size - comum)
}

const destinoId = (d: Destino) => (d.ignorar ? 'I' : d.transferencia_para ? 'T:' + d.transferencia_para : 'C:' + d.categoria_id)

type Grupo = { palavras: string[]; total: number; destinos: Map<string, { destino: Destino; vezes: number }> }

/** Índice do histórico por conta + sinal + chave. Montado uma vez por tela. */
export class Memoria {
  private grupos = new Map<string, Grupo>()

  constructor(historico: Historico[]) {
    for (const h of historico) {
      if (!h.categoria_id && !h.transferencia_para && !h.ignorar) continue
      const k = chave(h.descricao)
      if (!k) continue
      const id = `${h.conta_id}|${h.sinal}|${k}`
      let g = this.grupos.get(id)
      if (!g) { g = { palavras: palavras(h.descricao), total: 0, destinos: new Map() }; this.grupos.set(id, g) }
      g.total++
      const d = destinoId(h)
      const atual = g.destinos.get(d)
      if (atual) atual.vezes++
      else g.destinos.set(d, { destino: { categoria_id: h.categoria_id, transferencia_para: h.transferencia_para, ignorar: h.ignorar }, vezes: 1 })
    }
  }

  get tamanho() { return this.grupos.size }

  /** Melhor palpite para uma linha do extrato, ou null. */
  sugerir(descricao: string | null, valor: number, conta_id: string, regras: RegraSimples[] = []): Sugestao | null {
    const sinal = valor >= 0 ? 'entrada' : 'saida'
    const texto = (descricao ?? '').toLowerCase()

    // 1. regra escrita pelo usuário vale mais que o histórico
    const r = regras.find((x) => (!x.sinal || x.sinal === sinal) && (!x.conta_id || x.conta_id === conta_id) && texto.includes(x.padrao.toLowerCase()))
    if (r) return { categoria_id: r.categoria_id, transferencia_para: null, confianca: 'alta', origem: 'regra', vezes: 0, explicacao: `regra "${r.padrao}"` }

    // 2. mesma descrição já apropriada antes nesta conta
    const k = chave(descricao)
    if (!k) return null
    const exato = this.grupos.get(`${conta_id}|${sinal}|${k}`)
    if (exato) return this.decidir(exato, true)

    // 3. descrição parecida (ex.: mesmo favorecido com texto um pouco diferente)
    const minhas = palavras(descricao)
    let melhor: Grupo | null = null, nota = 0
    for (const [id, g] of this.grupos) {
      if (!id.startsWith(`${conta_id}|${sinal}|`)) continue
      const s = semelhanca(minhas, g.palavras)
      if (s > nota) { nota = s; melhor = g }
    }
    if (melhor && nota >= 0.6) return this.decidir(melhor, false, nota)
    return null
  }

  private decidir(g: Grupo, exato: boolean, nota = 1): Sugestao {
    const lista = [...g.destinos.values()].sort((a, b) => b.vezes - a.vezes)
    const top = lista[0]
    const acordo = top.vezes / g.total
    // alta = já aconteceu ao menos 2 vezes, sempre (ou quase) no mesmo lugar, com a descrição idêntica
    const confianca: Confianca = exato && g.total >= 2 && acordo >= 0.9 ? 'alta'
      : (exato && acordo >= 0.6) || (nota >= 0.8 && acordo >= 0.9) ? 'media' : 'baixa'
    const vezes = top.vezes
    const explicacao = exato
      ? `${vezes} de ${g.total} vez(es) com a mesma descrição`
      : `descrição parecida (${Math.round(nota * 100)}%), ${vezes} vez(es)`
    return { ...top.destino, confianca, origem: 'historico', vezes, explicacao }
  }
}

/** Converte lançamentos do banco no histórico visto por cada conta (a transferência aparece nas duas pontas). */
export function historicoDeLancamentos(ls: { descricao: string | null; tipo: string; conta_id: string | null; conta_destino_id: string | null; categoria_id: string | null }[]): Historico[] {
  const h: Historico[] = []
  for (const l of ls) {
    if (!l.conta_id) continue
    if (l.tipo === 'transferencia' && l.conta_destino_id) {
      h.push({ descricao: l.descricao, sinal: 'saida', conta_id: l.conta_id, categoria_id: null, transferencia_para: l.conta_destino_id })
      h.push({ descricao: l.descricao, sinal: 'entrada', conta_id: l.conta_destino_id, categoria_id: null, transferencia_para: l.conta_id })
    } else if (l.tipo === 'entrada' || l.tipo === 'saida') {
      h.push({ descricao: l.descricao, sinal: l.tipo, conta_id: l.conta_id, categoria_id: l.categoria_id, transferencia_para: null })
    }
  }
  return h
}

/** Linhas de extrato que foram ignoradas (ex.: a outra ponta de uma transferência) também ensinam. */
export function historicoDeIgnorados(ms: { descricao: string | null; valor: number; conta_id: string }[]): Historico[] {
  return ms.map((m) => ({ descricao: m.descricao, sinal: m.valor >= 0 ? 'entrada' : 'saida', conta_id: m.conta_id, categoria_id: null, transferencia_para: null, ignorar: true }))
}
