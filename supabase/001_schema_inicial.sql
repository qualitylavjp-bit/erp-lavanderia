-- =====================================================================
-- ERP Lavanda Prime — schema inicial
-- Substitui o Tiny ERP (Olist). Núcleo: financeiro por conciliação de
-- OFX + DRE (regime de caixa) por loja. Secundário: compras/estoque
-- de insumos a partir de XML de NF-e.
-- Mesmo padrão do ERP de obras (empresas/membros/RLS por empresa).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Empresa, lojas e usuários
-- ---------------------------------------------------------------------
create table empresas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  cnpj        text,
  created_at  timestamptz not null default now()
);

create table lojas (                       -- Altiplano, Manaíra
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (empresa_id, nome)
);

create table membros (
  empresa_id  uuid not null references empresas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  papel       text not null default 'operador'
              check (papel in ('admin','operador','leitura')),
  created_at  timestamptz not null default now(),
  primary key (empresa_id, user_id)
);

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------
create table contatos (                    -- clientes, fornecedores, funcionários
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  fantasia    text,
  tipos       text[] not null default '{}', -- {'cliente','fornecedor','funcionario','outro'}
  cpf_cnpj    text,
  telefone    text,
  email       text,
  cidade      text,
  uf          text,
  obs         text,
  ativo       boolean not null default true,
  tiny_id     text,                          -- rastreio da migração
  created_at  timestamptz not null default now()
);
create unique index contatos_doc_uk on contatos(empresa_id, cpf_cnpj) where cpf_cnpj is not null;

create table contas (                      -- Caixa, Banco Inter, Santander, GetNet...
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references empresas(id) on delete cascade,
  loja_id       uuid references lojas(id),
  nome          text not null,
  tipo          text not null check (tipo in ('banco','caixa','adquirente','outro')),
  banco         text,
  agencia       text,
  numero        text,
  ofx_bankid    text,                        -- casa o OFX com a conta automaticamente
  ofx_acctid    text,
  saldo_inicial numeric(14,2) not null default 0,
  saldo_inicial_data date,
  ativo         boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (empresa_id, nome)
);

-- Grupos do DRE (Prestação de serviço, Administrativas, Operacionais,
-- Pessoal, Impostos, Marketing, Financeiras, Royalties, Retirada dos sócios)
create table grupos_dre (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  tipo        text not null check (tipo in ('entrada','saida')),
  ordem       smallint not null default 0,
  no_resultado boolean not null default true, -- false p/ itens fora do resultado operacional (ex.: retirada de sócios, se desejar)
  unique (empresa_id, nome, tipo)
);

create table categorias (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  grupo_id    uuid not null references grupos_dre(id),
  nome        text not null,
  tipo        text not null check (tipo in ('entrada','saida')),
  ativo       boolean not null default true,
  unique (empresa_id, nome, tipo)
);

-- ---------------------------------------------------------------------
-- Financeiro: lançamentos (realizados e a pagar/receber)
-- ---------------------------------------------------------------------
create table lancamentos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  loja_id         uuid references lojas(id),
  tipo            text not null check (tipo in ('entrada','saida','transferencia')),
  conta_id        uuid references contas(id),
  conta_destino_id uuid references contas(id),       -- só transferência
  categoria_id    uuid references categorias(id),
  contato_id      uuid references contatos(id),
  descricao       text,
  numero_documento text,
  valor           numeric(14,2) not null check (valor >= 0),
  competencia     date,                              -- mês de referência (opcional)
  vencimento      date,
  data_pagamento  date,                              -- preenchida = realizado (regime de caixa)
  status          text not null default 'aberto'
                  check (status in ('aberto','pago','cancelado')),
  parcela         smallint,
  total_parcelas  smallint,
  nf_entrada_id   uuid,                              -- FK adicionada abaixo
  origem          text not null default 'manual'
                  check (origem in ('manual','ofx','tiny','nfe','folha')),
  tiny_id         text,
  obs             text,
  criado_por      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  check (tipo <> 'transferencia' or conta_destino_id is not null),
  check (status <> 'pago' or data_pagamento is not null)
);
create index lanc_empresa_data on lancamentos(empresa_id, data_pagamento);
create index lanc_conta on lancamentos(conta_id, data_pagamento);

create table anexos (
  id            uuid primary key default gen_random_uuid(),
  lancamento_id uuid not null references lancamentos(id) on delete cascade,
  caminho       text not null,                -- storage path
  nome_arquivo  text,
  tamanho_bytes integer,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Extratos OFX e conciliação
-- ---------------------------------------------------------------------
create table extrato_importacoes (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id) on delete cascade,
  conta_id     uuid not null references contas(id),
  arquivo      text not null,
  inicio       date,
  fim          date,
  saldo_banco  numeric(14,2),
  saldo_data   date,
  qtd_lidos    integer,
  qtd_novos    integer,
  criado_por   uuid references auth.users(id),
  created_at   timestamptz not null default now()
);

create table extrato_movimentos (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id) on delete cascade,
  conta_id       uuid not null references contas(id),
  importacao_id  uuid references extrato_importacoes(id) on delete set null,
  data           date not null,
  valor          numeric(14,2) not null,       -- sinal do banco (+ crédito / - débito)
  descricao      text,
  documento      text,
  fitid          text,
  lancamento_id  uuid references lancamentos(id) on delete set null,  -- conciliado
  ignorado       boolean not null default false,
  created_at     timestamptz not null default now()
);
-- evita duplicar a mesma transação ao reimportar o mesmo OFX
create unique index extrato_mov_fitid_uk on extrato_movimentos(conta_id, fitid) where fitid is not null;
create index extrato_mov_pendentes on extrato_movimentos(conta_id, data)
  where lancamento_id is null and not ignorado;

-- Regras de sugestão automática na conciliação
-- ex.: descrição contém 'Indice Construcoes' -> Aluguel do imóvel
create table regras_conciliacao (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references empresas(id) on delete cascade,
  conta_id      uuid references contas(id),         -- null = vale p/ todas
  padrao        text not null,                      -- trecho (ilike) da descrição do OFX
  sinal         text check (sinal in ('entrada','saida')),
  categoria_id  uuid not null references categorias(id),
  contato_id    uuid references contatos(id),
  prioridade    smallint not null default 0,
  ativo         boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Compras e estoque de insumos
-- ---------------------------------------------------------------------
create table produtos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  descricao       text not null,
  sku             text,
  unidade         text not null default 'UN',     -- unidade de controle/consumo
  categoria       text,                           -- químico, cabide, embalagem, papel...
  estoque_minimo  numeric(14,3),
  ativo           boolean not null default true,
  tiny_id         text,
  created_at      timestamptz not null default now()
);

-- De-para fornecedor -> produto (resolve a duplicação de produtos do Tiny)
create table produto_fornecedor (
  id             uuid primary key default gen_random_uuid(),
  produto_id     uuid not null references produtos(id) on delete cascade,
  contato_id     uuid not null references contatos(id),
  codigo_fornecedor text,
  ean            text,
  unidade_compra text,
  fator_conversao numeric(14,6) not null default 1, -- 1 unid. de compra = N unid. de controle
  unique (contato_id, codigo_fornecedor)
);

create table nf_entradas (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references empresas(id) on delete cascade,
  loja_id       uuid references lojas(id),
  contato_id    uuid references contatos(id),
  chave         text,                           -- chave de acesso (44 dígitos)
  numero        text,
  serie         text,
  data_emissao  date,
  data_entrada  date,
  valor_total   numeric(14,2),
  xml_caminho   text,                           -- storage path do XML
  tiny_id       text,
  created_at    timestamptz not null default now()
);
create unique index nf_entradas_chave_uk on nf_entradas(empresa_id, chave) where chave is not null;

alter table lancamentos
  add constraint lancamentos_nf_fk foreign key (nf_entrada_id) references nf_entradas(id) on delete set null;

create table nf_entrada_itens (
  id             uuid primary key default gen_random_uuid(),
  nf_entrada_id  uuid not null references nf_entradas(id) on delete cascade,
  produto_id     uuid references produtos(id),
  codigo_fornecedor text,
  descricao_nf   text,
  ncm            text,
  cfop           text,
  unidade_nf     text,
  quantidade     numeric(14,4),
  valor_unitario numeric(14,6),
  valor_total    numeric(14,2)
);

create table estoque_movimentos (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references empresas(id) on delete cascade,
  loja_id       uuid references lojas(id),
  produto_id    uuid not null references produtos(id),
  data          date not null,
  tipo          text not null check (tipo in ('entrada','saida','ajuste','contagem')),
  quantidade    numeric(14,4) not null,          -- sempre na unidade de controle; saída negativa
  custo_unitario numeric(14,6),
  nf_item_id    uuid references nf_entrada_itens(id) on delete set null,
  obs           text,
  criado_por    uuid references auth.users(id),
  created_at    timestamptz not null default now()
);
create index estoque_mov_prod on estoque_movimentos(produto_id, data);

-- ---------------------------------------------------------------------
-- Views de relatório
-- ---------------------------------------------------------------------
-- DRE mensal em regime de caixa (equivale ao Balancete do Tiny por grupo)
create view vw_dre_mensal with (security_invoker = true) as
select l.empresa_id,
       l.loja_id,
       date_trunc('month', l.data_pagamento)::date as mes,
       g.tipo,
       g.ordem,
       g.nome  as grupo,
       c.nome  as categoria,
       sum(l.valor) as valor
from lancamentos l
join categorias c on c.id = l.categoria_id
join grupos_dre g on g.id = c.grupo_id
where l.status = 'pago' and l.tipo in ('entrada','saida')
group by 1,2,3,4,5,6,7;

create view vw_saldo_estoque with (security_invoker = true) as
select p.empresa_id, p.id as produto_id, p.descricao, p.unidade,
       coalesce(sum(m.quantidade),0) as saldo
from produtos p
left join estoque_movimentos m on m.produto_id = p.id
group by 1,2,3,4;

-- ---------------------------------------------------------------------
-- RLS: cada usuário só vê dados das empresas em que é membro
-- ---------------------------------------------------------------------
create or replace function public.eh_membro(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros m where m.empresa_id = e and m.user_id = auth.uid());
$$;

do $$
declare t text;
begin
  foreach t in array array['lojas','contatos','contas','grupos_dre','categorias','lancamentos',
                           'extrato_importacoes','extrato_movimentos','regras_conciliacao',
                           'produtos','nf_entradas','estoque_movimentos']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for all to authenticated using (eh_membro(empresa_id)) with check (eh_membro(empresa_id))', t||'_membro', t);
  end loop;
end $$;

alter table empresas enable row level security;
create policy empresas_membro on empresas for select to authenticated using (eh_membro(id));

alter table membros enable row level security;
create policy membros_proprio on membros for select to authenticated using (user_id = auth.uid() or eh_membro(empresa_id));

alter table anexos enable row level security;
create policy anexos_membro on anexos for all to authenticated
  using (exists (select 1 from lancamentos l where l.id = lancamento_id and eh_membro(l.empresa_id)))
  with check (exists (select 1 from lancamentos l where l.id = lancamento_id and eh_membro(l.empresa_id)));

alter table produto_fornecedor enable row level security;
create policy produto_fornecedor_membro on produto_fornecedor for all to authenticated
  using (exists (select 1 from produtos p where p.id = produto_id and eh_membro(p.empresa_id)))
  with check (exists (select 1 from produtos p where p.id = produto_id and eh_membro(p.empresa_id)));

alter table nf_entrada_itens enable row level security;
create policy nf_itens_membro on nf_entrada_itens for all to authenticated
  using (exists (select 1 from nf_entradas n where n.id = nf_entrada_id and eh_membro(n.empresa_id)))
  with check (exists (select 1 from nf_entradas n where n.id = nf_entrada_id and eh_membro(n.empresa_id)));

-- Função usada pelo RLS: só usuários autenticados executam
revoke execute on function public.eh_membro(uuid) from public, anon;
grant execute on function public.eh_membro(uuid) to authenticated;
