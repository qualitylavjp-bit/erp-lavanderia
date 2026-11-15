# ERP Lavanda Prime

ERP próprio da Lavanda Prime Serviços Ltda (lojas Altiplano e Manaíra), substituindo o Tiny ERP (Olist).

## Escopo
- **Financeiro (núcleo):** importação de OFX por conta (Banco Inter, Santander), conciliação com regras de categoria automática, contas a pagar/receber, transferências.
- **DRE:** regime de caixa, por loja e consolidado, com os mesmos grupos do Balancete do Tiny (Prestação de serviço, Administrativas, Operacionais, Pessoal, Impostos, Marketing, Financeiras, Royalties, Retirada dos sócios).
- **Compras e estoque de insumos:** importação de XML de NF-e, de-para fornecedor → produto (sem duplicar), saídas/contagem de estoque.
- **Migração:** histórico completo do Tiny via backup (CSV + XML).

## Banco de dados (Supabase / Postgres)
- `supabase/001_schema_inicial.sql` — tabelas, views (`vw_dre_mensal`, `vw_saldo_estoque`) e RLS por empresa.
- `supabase/002_seed_lavanda.sql` — empresa, lojas, contas e plano de categorias/grupos do DRE.
