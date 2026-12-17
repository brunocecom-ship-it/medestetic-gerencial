-- =====================================================================
-- Sistema gerencial de licitações – MedEstetic
-- Banco de dados (Supabase / Postgres)
-- =====================================================================

-- ---------- Equipe e papéis ----------
create table if not exists public.equipe (
  email      text primary key,
  nome       text,
  papel      text not null default 'lic' check (papel in ('lic','com','log','fin','cot')),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);
comment on table public.equipe is 'Quem pode entrar no sistema e com qual papel: lic=Licitação, com=Comercial/Diretoria, log=Logística, fin=Financeiro, cot=Cotação';

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.equipe
  where lower(email) = lower(coalesce(auth.jwt() ->> 'email','')) and ativo
$$;

create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select public.meu_papel() is not null
$$;

create or replace function public.pode_editar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('lic','com','log','fin'), false)
$$;

-- ---------- Cadastros ----------
create table if not exists public.orgaos (
  id         text primary key,
  nome       text not null,
  uf         text,
  apelidos   text[] not null default '{}',
  contatos   jsonb  not null default '{}'::jsonb,
  obs        text,
  criado_em  timestamptz not null default now()
);

create table if not exists public.atas (
  id              text primary key,             -- chave curta, ex.: FUN, MGA2
  numero          text not null,                -- Ata 54/2026, Contrato 381/2025
  orgao_id        text not null references public.orgaos(id),
  pregao          text,
  objeto          text,
  vigencia        date,
  situacao        text,                         -- Vigente, Vencida, Esgotada, Ata cancelada, Vigência a confirmar
  aviso_saldo_em  date,
  contato         text,
  resposta_aviso  text,
  documento       text,                         -- arquivo na pasta Contratos e Atas
  obs             text,
  criado_em       timestamptz not null default now()
);

create table if not exists public.ata_itens (
  id              text primary key,             -- ex.: FUN-3
  ata_id          text not null references public.atas(id) on delete cascade,
  item            text,
  produto         text not null,
  unidade         text,
  valor_unit      numeric(14,4) not null default 0,
  qtd_contratada  numeric(14,2) not null default 0,
  criado_em       timestamptz not null default now()
);

-- ---------- Empenhos ----------
create table if not exists public.empenhos (
  id              uuid primary key default gen_random_uuid(),
  numero          text not null,
  orgao_id        text references public.orgaos(id),
  data            date,
  prazo_entrega   date,
  entrega         text not null default 'Pendente' check (entrega in ('A confirmar','Pendente','Parcial','Entregue')),
  recebido_em     date,
  fonte           text,
  ocorrencia      text,
  obs             text,
  criado_em       timestamptz not null default now(),
  criado_por      text default (auth.jwt() ->> 'email')
);

create table if not exists public.empenho_itens (
  id              uuid primary key default gen_random_uuid(),
  empenho_id      uuid not null references public.empenhos(id) on delete cascade,
  ata_item_id     text references public.ata_itens(id),
  descricao       text not null,
  qtd             numeric(14,2) not null,
  valor_unit      numeric(14,4) not null,
  obs             text
);
create index if not exists empenho_itens_ata_item on public.empenho_itens(ata_item_id);
create index if not exists empenho_itens_empenho on public.empenho_itens(empenho_id);

-- ---------- Cobranças e e-mails ----------
create table if not exists public.cobrancas (
  id              uuid primary key default gen_random_uuid(),
  orgao_id        text references public.orgaos(id),
  ata_id          text references public.atas(id),
  empenhos        text,
  notas_fiscais   text,
  valor_cobrado   numeric(14,2),
  cobrado_em      date,
  contato         text,
  status          text not null default 'A cobrar',
  data_pagamento  date,
  valor_recebido  numeric(14,2),
  comprovante     text,
  obs             text,
  criado_em       timestamptz not null default now()
);

create table if not exists public.emails (
  id              uuid primary key default gen_random_uuid(),
  enviado_em      timestamptz,
  orgao_id        text references public.orgaos(id),
  tipo            text,           -- Cobrança de pagamento, Aviso de saldo de ata, Troca de marca...
  valor           numeric(14,2),
  status          text,
  para            text,
  assunto         text,
  referencia      text,
  obs             text,
  criado_em       timestamptz not null default now()
);

-- ---------- Agenda de licitações e cotação ----------
create table if not exists public.licitacoes (
  id              text primary key default ('L' || floor(extract(epoch from now())*1000)::text),
  data_sessao     date,
  hora            text,
  orgao           text,
  pregao          text,
  portal          text,
  objeto          text,
  estimado        text,
  status          text not null default 'edital',
  responsavel     text,
  prazo_cotacao   date,
  margem          numeric(6,4) not null default 0.5,
  valor_ganho     numeric(14,2),
  condicoes       jsonb not null default '[]'::jsonb,
  alertas         jsonb not null default '[]'::jsonb,
  aviso           text,
  arquivo         text,
  criado_em       timestamptz not null default now()
);

create table if not exists public.licitacao_itens (
  id              uuid primary key default gen_random_uuid(),
  licitacao_id    text not null references public.licitacoes(id) on delete cascade,
  ordem           int,
  n               text,
  lote            text,
  descricao       text,
  unidade         text,
  qtd             numeric(14,2),
  valor_estimado  numeric(14,4),
  participacao    text,
  custo           numeric(14,4),
  marca           text,
  fornecedor      text,
  atualizado_por  text,
  atualizado_em   timestamptz
);
create index if not exists licitacao_itens_lic on public.licitacao_itens(licitacao_id);

-- ---------- Histórico (quem fez o quê) ----------
create table if not exists public.historico (
  id        bigserial primary key,
  quando    timestamptz not null default now(),
  quem      text default (auth.jwt() ->> 'email'),
  tabela    text,
  registro  text,
  acao      text,
  dados     jsonb
);

create or replace function public.registra_historico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.historico(tabela, registro, acao, dados)
  values (tg_table_name,
          coalesce((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',''),
          tg_op,
          case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create or replace function public.marca_cotacao() returns trigger
language plpgsql as $$
begin
  new.atualizado_por := auth.jwt() ->> 'email';
  new.atualizado_em  := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['orgaos','atas','ata_itens','empenhos','empenho_itens','cobrancas','emails','licitacoes','equipe'] loop
    execute format('drop trigger if exists hist_%1$s on public.%1$s', t);
    execute format('create trigger hist_%1$s after insert or update or delete on public.%1$s for each row execute function public.registra_historico()', t);
  end loop;
end $$;
drop trigger if exists cot_marca on public.licitacao_itens;
create trigger cot_marca before update on public.licitacao_itens for each row execute function public.marca_cotacao();

-- ---------- Visões de saldo (calculado, nunca digitado) ----------
create or replace view public.v_saldo_itens with (security_invoker = true) as
select i.id, i.ata_id, i.item, i.produto, i.unidade, i.valor_unit, i.qtd_contratada,
       coalesce(sum(e.qtd),0)                         as qtd_empenhada,
       i.qtd_contratada - coalesce(sum(e.qtd),0)      as qtd_saldo,
       i.qtd_contratada * i.valor_unit                as valor_contratado,
       coalesce(sum(e.qtd),0) * i.valor_unit          as valor_empenhado,
       (i.qtd_contratada - coalesce(sum(e.qtd),0)) * i.valor_unit as valor_saldo
from public.ata_itens i
left join public.empenho_itens e on e.ata_item_id = i.id
group by i.id;

create or replace view public.v_saldo_atas with (security_invoker = true) as
select a.*, o.nome as orgao_nome, o.uf,
       coalesce(sum(s.valor_contratado),0) as valor_contratado,
       coalesce(sum(s.valor_empenhado),0)  as valor_empenhado,
       coalesce(sum(s.valor_saldo),0)      as valor_saldo
from public.atas a
join public.orgaos o on o.id = a.orgao_id
left join public.v_saldo_itens s on s.ata_id = a.id
group by a.id, o.nome, o.uf;

-- ---------- Segurança (RLS): só a equipe cadastrada vê e edita ----------
do $$
declare t text;
begin
  foreach t in array array['orgaos','atas','ata_itens','empenhos','empenho_itens','cobrancas','emails','licitacoes','licitacao_itens','historico','equipe'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists ler on public.%I', t);
    execute format('create policy ler on public.%I for select to authenticated using (public.eh_equipe())', t);
  end loop;
  foreach t in array array['orgaos','atas','ata_itens','empenhos','empenho_itens','cobrancas','emails','licitacoes'] loop
    execute format('drop policy if exists escrever on public.%I', t);
    execute format('create policy escrever on public.%I for all to authenticated using (public.pode_editar()) with check (public.pode_editar())', t);
  end loop;
end $$;

-- cotação: a funcionária (papel cot) edita só custo/marca/fornecedor dos itens; o resto da equipe edita tudo
drop policy if exists escrever on public.licitacao_itens;
create policy escrever on public.licitacao_itens for all to authenticated using (public.pode_editar()) with check (public.pode_editar());
drop policy if exists cotar on public.licitacao_itens;
create policy cotar on public.licitacao_itens for update to authenticated using (public.meu_papel() = 'cot') with check (public.meu_papel() = 'cot');
create or replace function public.trava_cotacao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.meu_papel() = 'cot' and (new.descricao is distinct from old.descricao or new.qtd is distinct from old.qtd
     or new.valor_estimado is distinct from old.valor_estimado or new.n is distinct from old.n or new.licitacao_id is distinct from old.licitacao_id) then
    raise exception 'A cotação só pode alterar custo, marca e fornecedor';
  end if;
  return new;
end $$;
drop trigger if exists cot_trava on public.licitacao_itens;
create trigger cot_trava before update on public.licitacao_itens for each row execute function public.trava_cotacao();
-- a funcionária pode marcar a cotação como concluída
drop policy if exists cot_status on public.licitacoes;
create policy cot_status on public.licitacoes for update to authenticated using (public.meu_papel() = 'cot') with check (public.meu_papel() = 'cot');

-- equipe: só o papel Licitação (administrador) cadastra pessoas
drop policy if exists admin on public.equipe;
create policy admin on public.equipe for all to authenticated using (public.meu_papel() = 'lic') with check (public.meu_papel() = 'lic');

-- visões e funções acessíveis ao usuário logado
grant select on public.v_saldo_itens, public.v_saldo_atas to authenticated;
revoke all on public.v_saldo_itens, public.v_saldo_atas from anon;

-- atualizações ao vivo (a cotação aparece na hora para todos)
do $$ begin
  begin alter publication supabase_realtime add table public.licitacao_itens; exception when others then null; end;
  begin alter publication supabase_realtime add table public.licitacoes; exception when others then null; end;
  begin alter publication supabase_realtime add table public.empenhos; exception when others then null; end;
end $$;

-- ---------- Documentos anexados (atas, contratos, empenhos, licitações, cobranças) ----------
create table if not exists public.documentos (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('ata','empenho','licitacao','cobranca')),
  ref_id       text not null,
  nome         text not null,
  caminho      text not null unique,
  tamanho      bigint,
  enviado_por  text default (auth.jwt() ->> 'email'),
  enviado_em   timestamptz not null default now()
);
create index if not exists documentos_ref on public.documentos(tipo, ref_id);
alter table public.documentos enable row level security;
drop policy if exists ler on public.documentos;
create policy ler on public.documentos for select to authenticated using (public.eh_equipe());
drop policy if exists escrever on public.documentos;
create policy escrever on public.documentos for all to authenticated using (public.pode_editar()) with check (public.pode_editar());
drop trigger if exists hist_documentos on public.documentos;
create trigger hist_documentos after insert or update or delete on public.documentos for each row execute function public.registra_historico();

-- pasta privada no Storage
insert into storage.buckets (id, name, public, file_size_limit)
values ('documentos', 'documentos', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "docs ler" on storage.objects;
create policy "docs ler" on storage.objects for select to authenticated using (bucket_id = 'documentos' and public.eh_equipe());
drop policy if exists "docs enviar" on storage.objects;
create policy "docs enviar" on storage.objects for insert to authenticated with check (bucket_id = 'documentos' and public.pode_editar());
drop policy if exists "docs apagar" on storage.objects;
create policy "docs apagar" on storage.objects for delete to authenticated using (bucket_id = 'documentos' and public.pode_editar());

-- ---------- Propostas, pedidos e dados da empresa ----------
create table if not exists public.empresa_config (
  id         int primary key default 1 check (id = 1),
  dados      jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);
insert into public.empresa_config (id, dados) values (1, jsonb_build_object(
  'razao','MED ESTETIC COMERCIO LTDA','fantasia','MED ESTETIC','cnpj','22.109.976/0001-30',
  'endereco','Av. Sete de Setembro, 2451 Sala 1209 – Centro – Curitiba/PR','endereco_curto','Av. Sete de Setembro, 2451',
  'cidade','Curitiba','telefone','(41) 98737-0578','email','licitacao@medestetic.com.br',
  'validade_dias',120,'prazo_entrega','Conforme edital','vendedor','2 - TIANY',
  'banco','','agencia','','conta','','rep_nome','','rep_cargo','Representante Legal','rep_cpf',''
)) on conflict (id) do nothing;

create table if not exists public.propostas (
  id            uuid primary key default gen_random_uuid(),
  numero        bigserial,
  tipo          text not null default 'ajustada' check (tipo in ('ajustada','orcamento')),
  licitacao_id  text references public.licitacoes(id) on delete set null,
  orgao_id      text references public.orgaos(id),
  destinatario  text,
  edital        text,
  objeto        text,
  data          date not null default current_date,
  validade_dias int,
  prazo_entrega text,
  observacoes   text,
  status        text not null default 'Rascunho',
  criado_por    text default (auth.jwt() ->> 'email'),
  criado_em     timestamptz not null default now()
);
create table if not exists public.proposta_itens (
  id           uuid primary key default gen_random_uuid(),
  proposta_id  uuid not null references public.propostas(id) on delete cascade,
  ordem        int,
  item         text,
  descricao    text,
  marca        text,
  anvisa       text,
  unidade      text,
  qtd          numeric(14,2),
  valor_unit   numeric(14,4)
);
create index if not exists proposta_itens_p on public.proposta_itens(proposta_id);

create table if not exists public.pedidos (
  id             uuid primary key default gen_random_uuid(),
  numero         bigserial,
  tipo           text not null check (tipo in ('venda','compra')),
  orgao_id       text references public.orgaos(id),
  empenho_id     uuid references public.empenhos(id) on delete set null,
  fornecedor     text,
  contato        text,
  data           date not null default current_date,
  forma_pagamento text,
  prazo_dias     int,
  vendedor       text,
  observacoes    text,
  status         text not null default 'Aberto',
  etapas         jsonb not null default '{}'::jsonb,   -- separado/conferido/liberado/faturado: {por, em}
  criado_por     text default (auth.jwt() ->> 'email'),
  criado_em      timestamptz not null default now()
);
create table if not exists public.pedido_itens (
  id           uuid primary key default gen_random_uuid(),
  pedido_id    uuid not null references public.pedidos(id) on delete cascade,
  ordem        int,
  codigo       text,
  descricao    text,
  unidade      text,
  marca        text,
  qtd          numeric(14,2),
  valor_unit   numeric(14,4),
  lote         text,
  validade     date
);
create index if not exists pedido_itens_p on public.pedido_itens(pedido_id);

do $$
declare t text;
begin
  foreach t in array array['empresa_config','propostas','proposta_itens','pedidos','pedido_itens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists ler on public.%I', t);
    execute format('create policy ler on public.%I for select to authenticated using (public.eh_equipe())', t);
    execute format('drop policy if exists escrever on public.%I', t);
    execute format('create policy escrever on public.%I for all to authenticated using (public.pode_editar()) with check (public.pode_editar())', t);
    execute format('drop trigger if exists hist_%1$s on public.%1$s', t);
    execute format('create trigger hist_%1$s after insert or update or delete on public.%1$s for each row execute function public.registra_historico()', t);
  end loop;
end $$;
-- dados da empresa (banco, CPF): só o papel Licitação altera
drop policy if exists escrever on public.empresa_config;
create policy escrever on public.empresa_config for update to authenticated using (public.meu_papel() = 'lic') with check (public.meu_papel() = 'lic');

-- ===== Papel "ver" (sócios): veem tudo, não alteram nada =====
alter table public.equipe drop constraint if exists equipe_papel_check;
alter table public.equipe add constraint equipe_papel_check check (papel in ('lic','com','log','fin','cot','ver'));
