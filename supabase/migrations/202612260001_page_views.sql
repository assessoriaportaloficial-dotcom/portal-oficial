-- Contador próprio de audiência do PORTAL OFICIAL (2026-12-26, escolha do Victor).
-- O site registra cada página aberta com um identificador aleatório do navegador
-- (sem nome, e-mail ou IP gravado nesta tabela). Público só insere, ninguém lê
-- as linhas soltas: o painel lê só os totais pela função audience_stats().
-- Idempotente: pode rodar de novo sem apagar nada.

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  visitor_id uuid not null,
  path text not null check (char_length(path) between 1 and 300 and path like '/%'),
  created_at timestamptz not null default now()
);

create index if not exists page_views_created_at_idx on public.page_views (created_at desc);
create index if not exists page_views_path_idx on public.page_views (path);

alter table public.page_views enable row level security;
revoke all on public.page_views from public, anon, authenticated;
grant insert on public.page_views to anon, authenticated;

drop policy if exists page_views_public_insert on public.page_views;
create policy page_views_public_insert on public.page_views
for insert to anon, authenticated
with check (true);

-- Totais para os cards de Audiência do painel. Só equipe logada (perfil no CMS)
-- enxerga; no editor SQL do Supabase (sem usuário) também roda, para conferência.
create or replace function public.audience_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  today_start timestamptz := ((now() at time zone 'America/Sao_Paulo')::date)::timestamp
    at time zone 'America/Sao_Paulo';
  top_slug text;
  top_title text;
  top_views bigint;
begin
  if auth.uid() is not null
     and not exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'sem permissão';
  end if;

  select split_part(path, '/', 3), count(*)
    into top_slug, top_views
    from public.page_views
   where path like '/noticia/%'
   group by split_part(path, '/', 3)
   order by count(*) desc, max(created_at) desc
   limit 1;

  if top_slug is not null then
    select title into top_title from public.articles where slug = top_slug limit 1;
  end if;

  return jsonb_build_object(
    'active_now', (select count(distinct visitor_id) from public.page_views
                    where created_at >= now() - interval '30 minutes'),
    'visitors_today', (select count(distinct visitor_id) from public.page_views
                        where created_at >= today_start),
    'visitors_total', (select count(distinct visitor_id) from public.page_views),
    'pageviews_today', (select count(*) from public.page_views
                         where created_at >= today_start),
    'pageviews_total', (select count(*) from public.page_views),
    'top_article_title', coalesce(top_title, top_slug),
    'top_article_views', coalesce(top_views, 0)
  );
end;
$$;

revoke all on function public.audience_stats() from public, anon;
grant execute on function public.audience_stats() to authenticated;
