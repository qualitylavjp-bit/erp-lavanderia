# anil

ERP da Lavanda Prime Serviços Ltda (lojas Altiplano e Manaíra). Substitui o Tiny ERP.

O nome vem do anil, o azul que as lavanderias usavam para deixar o branco mais branco:
aqui ele deixa as contas claras. Símbolo: a gota de anil, que desce pelo fio do menu até a tela aberta.

## O que faz

- **Conciliação bancária:** importa o OFX de cada conta (Inter, Santander, GetNet), reconhece a conta
  pelo próprio arquivo, não duplica movimentos e sugere a categoria por regras ("Indice Construcoes" → Aluguel).
- **Lançamentos:** tudo o que foi conciliado, mais os lançamentos manuais (caixa em dinheiro).
- **DRE:** regime de caixa, mês a mês, consolidado ou por loja, com os grupos do antigo Balancete do Tiny.
- **Painel:** resultado do mês, pendências de conciliação e para onde foi o dinheiro.

## Como está montado

| Parte | Onde |
|---|---|
| App (React + Vite) | este repositório, branch `main` |
| Banco e login | Supabase, organização LavandaPrime (plano gratuito) |
| Hospedagem | Cloudflare Pages, publicado a partir do branch `main` |

Estrutura do banco em `supabase/` (`001_schema_inicial.sql`, `002_seed_lavanda.sql`).

## Rodar localmente

```bash
npm install
npm run dev
```

## Publicar (Cloudflare Pages)

- Framework preset: Vite · Build command: `npm run build` · Build output directory: `dist`
- O arquivo `public/_redirects` faz as rotas funcionarem ao recarregar a página.

## Acesso de usuários

Cada pessoa cria a conta no Supabase (Authentication → Users → Add user) e é vinculada à empresa em `membros`
(papel `admin`, `operador` ou `leitura`).
