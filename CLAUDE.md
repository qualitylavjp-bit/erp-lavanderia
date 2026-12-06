# anil — ERP da Lavanda Prime

ERP próprio da **Lavanda Prime Serviços Ltda** (CNPJ 27.081.650/0001-65), lavanderia franqueada em João Pessoa/PB
com duas lojas: **Altiplano** e **Manaíra**. Substitui o Tiny ERP (Olist), do qual só se usava de verdade o
financeiro (conciliação de OFX → Balancete/DRE) e, em segundo plano, compras/estoque de insumos por XML de NF-e.

- App no ar: https://anil-lavanda.pages.dev (Cloudflare Pages, publica sozinho a cada push no `main`)
- Repositório: `qualitylavjp-bit/erp-lavanderia` — todas as contas do projeto usam o e-mail qualitylavjp@gmail.com
- Mesmo padrão do **Prumo** (ERP de obras, repositório `dgconsultoriaprojetos/erp-obras`). Os dois são
  projetos separados: não misture banco, contas nem código entre eles.

## Como trabalhar aqui

- Usuário (Diego) é direto e técnico; prefere mudanças pequenas e incrementais, corrigidas uma de cada vez,
  a reescritas grandes. Pergunte quando algo for ambíguo em vez de supor.
- Toda a interface e as mensagens em **português do Brasil**. Nomes de variáveis e funções também em português
  (`lancamentos`, `conciliar`, `carregar`…), como no resto do código.
- Antes de commitar: `npm run build` precisa passar (o `tsc -b` faz a checagem de tipos).
- Commits pequenos, mensagem em português dizendo o que mudou para quem usa.

## Stack

- React 19 + Vite + TypeScript, React Router (BrowserRouter; `public/_redirects` faz o SPA funcionar no reload)
- Supabase (Postgres + Auth), plano gratuito — organização **LavandaPrime**, projeto `wugwktqtqvhdwdxttnug`
  (região us-east-1). Cliente em `src/supabase.ts` com a chave **publicável** (pode ficar no código; quem
  protege os dados é o RLS).
- Fonte Manrope (`@fontsource-variable/manrope`). Sem biblioteca de componentes: CSS próprio em `src/styles.css`.

```bash
npm install
npm run dev      # desenvolvimento
npm run build    # checagem de tipos + build (saída em dist/)
```

## Identidade visual

O nome vem do **anil**, o azul que as lavanderias usavam para deixar o branco mais branco ("Do extrato ao
resultado, tudo às claras."). Símbolo: a **gota de anil** (`src/Marca.tsx`), que no menu escorre por um fio até
o item ativo (`src/Layout.tsx`) e, no login, pinga e faz ondas.

Cores em `:root` de `src/styles.css`: `--anil` #1c2566 (menu), `--marca` #3443a8 (botões), fundo `--linho`
#f3f1ec, destaque `--lavanda` #a58bdb (nod à Lavanda Prime). Mantenha esse vocabulário ao criar telas novas
(`.cartao`, `.kpi`, `.barra`, `.titulo-acoes`, `.etiqueta`, `table.compacta`, `.nota`).

## Estrutura

```
src/
  main.tsx          rotas
  Layout.tsx        menu lateral (grupos Financeiro/Configurações), gota, seletor de loja no topo
  contexto.tsx      sessão, empresa, lojas, contas, grupos do DRE, categorias; lojaId selecionada
  aprendizado.ts    motor de apropriação automática (ver abaixo)
  ofx.ts            leitor de OFX (SGML e XML; Inter e Santander)
  componentes.tsx   SelectCategoria (agrupada por grupo do DRE)
  format.ts         reais, datas, meses
  pages/            Painel, Conciliacao, Lancamentos, Dre, Regras, Contas, Login, Senha
supabase/           SQL do banco (ver "Banco")
scripts/, .github/  backup noturno (AINDA NÃO ATIVO — ver Pendências)
```

## Banco (Supabase)

Tabelas principais (todas com `empresa_id` e RLS por empresa via `eh_membro(empresa_id)`):

- `empresas`, `lojas` (Altiplano, Manaíra), `membros` (user_id + papel `admin` | `operador` | `leitura`)
- `contas` — Banco Inter (Altiplano), Santander (Manaíra), Caixa, Caixa - Manaíra, Conta GetNet.
  `ofx_acctid`/`ofx_bankid` são gravados no primeiro OFX importado e servem para reconhecer a conta.
- `grupos_dre` + `categorias` — plano copiado do Tiny e conferido contra o Balancete: Prestação de serviço
  (Crédito, Débito, Pix, Dinheiro), Administrativas, Operacionais (inclui Insumos), Pessoal, Impostos
  (Simples Nacional), Marketing, Financeiras, Royalties (Ole Franquia), Retirada dos sócios (Pró-labore).
- `lancamentos` — tipo `entrada` | `saida` | `transferencia`; `status` `pago` = realizado (regime de caixa,
  usa `data_pagamento`); `origem` `ofx` | `manual` | `tiny` | `nfe` | `folha`. Valor sempre positivo; o sinal
  vem do tipo.
- `extrato_importacoes`, `extrato_movimentos` — linhas do OFX; `fitid` único por conta (não duplica ao
  reimportar); `lancamento_id` preenchido = conciliado; `ignorado` = outra ponta de transferência etc.
- `regras_conciliacao` — "descrição contém X → categoria Y" escritas pelo usuário.
- Compras/estoque (ainda sem tela): `produtos`, `produto_fornecedor` (de-para que evita duplicar produto),
  `nf_entradas`, `nf_entrada_itens`, `estoque_movimentos`.
- Views: `vw_dre_mensal` (DRE por mês/loja/grupo/categoria) e `vw_saldo_estoque`.

Migrações aplicadas no Supabase: `001_schema_inicial`, `002_revoga_anon_eh_membro`. Dados iniciais vieram de
`supabase/002_seed_lavanda.sql`. **`supabase/003_leitura_e_backup.sql` NÃO foi aplicada** (separa leitura de
escrita para o papel `leitura` e cria `backup_migracoes()`); aplicar só com o OK do usuário.

Mudanças de banco: escreva o SQL em `supabase/NNN_nome.sql`, aplique como migração e rode os advisors de
segurança do Supabase depois.

## Apropriação automática (`src/aprendizado.ts`)

A maior parte do extrato se repete todo mês (aluguel Indice Construções, Pix de salário para as mesmas
funcionárias, recebimentos de cartão/Pix "(total)", Simples, royalties). A descrição do banco é reduzida a uma
**chave** só com as palavras (sem números, códigos, acentos e conectivos) e a `Memoria` guarda, por
conta + sinal + chave, para onde ela foi apropriada antes (categoria, transferência ou ignorar).

- Ordem: regra do usuário → mesma chave no histórico → descrição parecida (Jaccard ≥ 0,6).
- **alta** (apropria sozinho ao importar): chave idêntica, ≥ 2 ocorrências, ≥ 90% no mesmo destino.
  **media/baixa**: só pré-preenche para o usuário confirmar.
- O histórico vem de `lancamentos` pagos dos últimos 24 meses + `extrato_movimentos` ignorados.
- Tudo apropriado automaticamente pode ser desfeito na própria linha.

Teste rápido do motor: `node --experimental-strip-types` num script que importe `src/aprendizado.ts`.

## Pendências (estado em dez/2026)

1. **Backup noturno + manter o Supabase acordado.** O plano gratuito pausa o projeto após 7 dias sem uso (já
   aconteceu uma vez). `scripts/backup.py` e `.github/workflows/backup.yml` estão escritos, mas não foram
   enviados ao GitHub nem ativados: depende de aplicar a migração 003, criar o usuário `backup@anil.app`
   (papel `leitura`) e o usuário cadastrar o secret `BACKUP_SENHA` no repositório. Pedir o OK antes.
2. **Importar o histórico do Tiny** (backup CSV + XML de NF-e gerado no Tiny em 16/11/2026): lançamentos do
   Caixa e bancos com categoria (alimentam a memória da apropriação), contas a pagar, contatos, produtos,
   notas de entrada. Depois, relatório dos lançamentos recorrentes para o usuário revisar.
3. Telas de compras/estoque de insumos (NF-e de entrada, consumo, ponto de reposição, custo por kg lavado).

## Cuidados

- Nunca defina, digite ou guarde senhas, tokens ou códigos de verificação: o usuário faz essas etapas.
- Usuários do anil são criados pelo usuário no painel do Supabase (Authentication → Add user) e depois
  vinculados em `membros`. Não há cadastro aberto na tela de login.
- Não apague dados do banco nem rode SQL destrutivo sem confirmação explícita.
