-- Sena Planner no Supabase: uma tabela chave/valor e o histórico das últimas versões do estado.
-- Só o servidor (chave service_role) acessa: RLS ligado e nenhuma política para anon/authenticated.
create table if not exists public.planner_kv (
  chave text primary key,
  valor jsonb not null,
  atualizado timestamptz not null default now()
);
alter table public.planner_kv enable row level security;

create table if not exists public.planner_historico (
  id bigserial primary key,
  rev bigint not null,
  valor jsonb not null,
  gravado timestamptz not null default now()
);
alter table public.planner_historico enable row level security;

-- Grava o estado com controle de versão (_rev). Se "base" não bate com a versão atual,
-- devolve conflito e o estado atual. Guarda as 40 últimas versões em planner_historico.
create or replace function public.planner_salvar_estado(novo jsonb, base bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  atual jsonb;
  rev_atual bigint;
begin
  select valor into atual from planner_kv where chave = 'estado' for update;
  rev_atual := coalesce((atual->>'_rev')::bigint, 0);
  if base is not null and atual is not null and base <> rev_atual then
    return jsonb_build_object('ok', false, 'conflito', true, 'estado', atual);
  end if;
  if atual is not null then
    insert into planner_historico(rev, valor) values (rev_atual, atual);
    delete from planner_historico where id in (
      select id from planner_historico order by id desc offset 40
    );
  end if;
  novo := jsonb_set(novo, '{_rev}', to_jsonb(rev_atual + 1));
  insert into planner_kv(chave, valor, atualizado) values ('estado', novo, now())
  on conflict (chave) do update set valor = excluded.valor, atualizado = now();
  return jsonb_build_object('ok', true, 'rev', rev_atual + 1);
end;
$$;
revoke all on function public.planner_salvar_estado(jsonb, bigint) from public, anon, authenticated;
grant execute on function public.planner_salvar_estado(jsonb, bigint) to service_role;
