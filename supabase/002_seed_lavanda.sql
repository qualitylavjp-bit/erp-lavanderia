-- =====================================================================
-- Seed: Lavanda Prime — empresa, lojas, contas e plano de categorias
-- Plano e grupos replicados do Tiny (conferidos contra o Balancete de ago/2026).
-- =====================================================================
do $$
declare
  e uuid;
  l_alt uuid; l_man uuid;
  g uuid;
begin
  insert into empresas (nome, cnpj) values ('Lavanda Prime Serviços Ltda', '27.081.650/0001-65')
  returning id into e;

  insert into lojas (empresa_id, nome) values (e, 'Altiplano') returning id into l_alt;
  insert into lojas (empresa_id, nome) values (e, 'Manaíra')   returning id into l_man;

  -- Contas financeiras existentes no Tiny
  insert into contas (empresa_id, loja_id, nome, tipo, banco) values
    (e, l_alt, 'Banco Inter',     'banco',      'Inter'),
    (e, l_man, 'Santander',       'banco',      'Santander'),
    (e, l_alt, 'Caixa',           'caixa',      null),
    (e, l_man, 'Caixa - Manaíra', 'caixa',      null),
    (e, null,  'Conta GetNet',    'adquirente', 'GetNet');

  -- Grupos do DRE (ordem = ordem de exibição)
  insert into grupos_dre (empresa_id, nome, tipo, ordem) values
    (e, 'Prestação de serviço',      'entrada', 10),
    (e, 'Operacionais',              'entrada', 20),
    (e, 'Administrativas',           'saida',   30),
    (e, 'Operacionais',              'saida',   40),
    (e, 'Pessoal',                   'saida',   50),
    (e, 'Impostos, taxas e contr.',  'saida',   60),
    (e, 'Marketing',                 'saida',   70),
    (e, 'Financeiras',               'saida',   80),
    (e, 'Royalties',                 'saida',   90),
    (e, 'Prestação de serviço',      'saida',   95),
    (e, 'Retirada dos sócios',       'saida',  100),
    (e, 'Sem grupo',                 'saida',  999);

  -- helper: insere categorias de um grupo
  create temp table _cat(grupo text, tipo text, nome text) on commit drop;
  insert into _cat values
    -- Entradas
    ('Prestação de serviço','entrada','Crédito'),
    ('Prestação de serviço','entrada','Débito'),
    ('Prestação de serviço','entrada','Pix'),
    ('Prestação de serviço','entrada','Dinheiro'),
    -- Administrativas
    ('Administrativas','saida','Aluguel do imóvel'),
    ('Administrativas','saida','Contador'),
    ('Administrativas','saida','Despesas loja'),
    ('Administrativas','saida','Manutenção predial'),
    ('Administrativas','saida','Segurança e Alarme'),
    ('Administrativas','saida','Seguros'),
    ('Administrativas','saida','Sistemas de terceiros (ERP)'),
    ('Administrativas','saida','Telefone, TV e Internet'),
    ('Administrativas','saida','IPTU/TCR'),
    ('Administrativas','saida','Móveis e utensílios'),
    ('Administrativas','saida','Reformas e benfeitorias'),
    -- Operacionais
    ('Operacionais','saida','Insumos'),
    ('Operacionais','saida','Energia Elétrica'),
    ('Operacionais','saida','Água e esgoto'),
    ('Operacionais','saida','Gás'),
    ('Operacionais','saida','Gasolina'),
    ('Operacionais','saida','Despesas com automóvel'),
    ('Operacionais','saida','Despesas com veículo'),
    ('Operacionais','saida','Manutenção de máquinas'),
    ('Operacionais','saida','Outras despesas operacionais'),
    ('Operacionais','saida','Terceirização de peças'),
    -- Pessoal
    ('Pessoal','saida','Salários'),
    ('Pessoal','saida','13 Salário'),
    ('Pessoal','saida','Férias'),
    ('Pessoal','saida','FGTS'),
    ('Pessoal','saida','INSS'),
    ('Pessoal','saida','Rescisão trabalhista'),
    ('Pessoal','saida','Vale Transporte'),
    ('Pessoal','saida','Diaristas'),
    ('Pessoal','saida','Assistência Odontológica/Médica'),
    -- Impostos
    ('Impostos, taxas e contr.','saida','Simples Nacional'),
    -- Marketing
    ('Marketing','saida','Fundo de Propaganda'),
    ('Marketing','saida','Marketing'),
    -- Financeiras
    ('Financeiras','saida','Tarifas Bancárias'),
    ('Financeiras','saida','Tarifas cartões crédito/débito'),
    -- Royalties
    ('Royalties','saida','Recolhimento de Royalties - Ole Franquia'),
    -- Retirada dos sócios
    ('Retirada dos sócios','saida','Pro-Labore'),
    ('Retirada dos sócios','saida','Retirada Sócios'),
    -- Sem grupo
    ('Sem grupo','saida','Sangria GetNet'),
    ('Sem grupo','saida','Sem categoria');

  insert into categorias (empresa_id, grupo_id, nome, tipo)
  select e, gd.id, c.nome, c.tipo
  from _cat c
  join grupos_dre gd on gd.empresa_id = e and gd.nome = c.grupo and gd.tipo = c.tipo;
end $$;
