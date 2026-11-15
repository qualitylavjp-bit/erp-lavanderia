/** Leitor de OFX (SGML 1.x e XML 2.x) — o formato que os bancos brasileiros exportam. */

export type MovOfx = { fitid: string; data: string; valor: number; descricao: string; documento: string | null; tipo: string }
export type Ofx = {
  banco: string | null; agencia: string | null; conta: string | null
  inicio: string | null; fim: string | null
  saldo: number | null; saldoData: string | null
  movimentos: MovOfx[]
}

function campo(bloco: string, tag: string): string | null {
  const m = bloco.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'))
  const v = m?.[1].trim()
  return v ? v : null
}

/** 20261021120000[-3:BRT] → 2026-10-21 */
function dataOfx(v: string | null): string | null {
  if (!v || v.length < 8) return null
  return `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`
}

function valorOfx(v: string | null): number {
  if (!v) return 0
  let s = v.replace(/\s/g, '')
  // alguns bancos usam vírgula como decimal
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.')
  else if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.')
  return Math.round(Number(s) * 100) / 100
}

/** Decodifica respeitando o CHARSET do cabeçalho (padrão dos bancos: windows-1252). */
export async function lerArquivoOfx(arquivo: File): Promise<Ofx> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  const cabecalho = new TextDecoder('ascii').decode(bytes.slice(0, 600))
  const utf8 = /ENCODING:\s*UTF-?8|encoding="utf-8"|CHARSET:\s*UTF-?8/i.test(cabecalho)
  const texto = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252').decode(bytes)
  return lerOfx(texto)
}

export function lerOfx(texto: string): Ofx {
  const movimentos: MovOfx[] = []
  const vistos = new Map<string, number>()
  for (const m of texto.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|(?=<\/BANKTRANLIST>))/gi)) {
    const b = m[1]
    const data = dataOfx(campo(b, 'DTPOSTED'))
    const valor = valorOfx(campo(b, 'TRNAMT'))
    if (!data || !valor) continue
    const memo = campo(b, 'MEMO')
    const nome = campo(b, 'NAME')
    const descricao = [nome, memo].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ') || campo(b, 'TRNTYPE') || 'Movimento'
    const documento = campo(b, 'CHECKNUM') ?? campo(b, 'REFNUM')
    // FITID nem sempre é único (a Caixa repete): a chave junta FITID + data + valor
    let chave = `${campo(b, 'FITID') ?? documento ?? ''}|${data}|${valor.toFixed(2)}`
    const n = vistos.get(chave) ?? 0
    vistos.set(chave, n + 1)
    if (n > 0) chave += `#${n + 1}`
    movimentos.push({ fitid: chave, data, valor, descricao, documento, tipo: campo(b, 'TRNTYPE') ?? '' })
  }
  const saldoBloco = texto.match(/<LEDGERBAL>([\s\S]*?)(?:<\/LEDGERBAL>|<AVAILBAL>|$)/i)?.[1] ?? ''
  return {
    banco: campo(texto, 'BANKID'),
    agencia: campo(texto, 'BRANCHID'),
    conta: campo(texto, 'ACCTID'),
    inicio: dataOfx(campo(texto, 'DTSTART')),
    fim: dataOfx(campo(texto, 'DTEND')),
    saldo: saldoBloco ? valorOfx(campo(saldoBloco, 'BALAMT')) : null,
    saldoData: saldoBloco ? dataOfx(campo(saldoBloco, 'DTASOF')) : null,
    movimentos,
  }
}
