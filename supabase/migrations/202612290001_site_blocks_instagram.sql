-- Aba Instagram do painel (Victor aprovou em 2026-12-29).
-- A migration 202612220001 criou site_blocks com allowlist de chaves
-- (top_ads, most_read, videos, settings). Sem incluir "instagram" nessa
-- lista, o upsert da aba nova viola o CHECK constraint e o botão Salvar
-- falha. Esta migration só amplia a lista e semeia a chave com os números
-- reais conferidos em 29/12/2026. Idempotente: pode rodar de novo sem
-- apagar edições (seed usa ON CONFLICT DO NOTHING).

-- Remove a allowlist antiga pelo nome e qualquer CHECK de allowlist da
-- coluna key (o Postgres grava "key in (...)" como key = ANY (ARRAY[...])),
-- depois recria já com a chave da aba Instagram.
alter table public.site_blocks drop constraint if exists site_blocks_key_check;

do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.site_blocks'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%key%in (%'
        or pg_get_constraintdef(oid) ilike '%key%any%array%')
  loop
    execute format('alter table public.site_blocks drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.site_blocks
  add constraint site_blocks_key_check
  check (key in ('top_ads', 'most_read', 'videos', 'settings', 'instagram'));

-- Números reais de 29/12/2026 como ponto de partida (não sobrescreve edições).
insert into public.site_blocks (key, data) values
  ('instagram', jsonb_set(
    '{
      "followers": 14091,
      "followers_yesterday_night": 14066,
      "goal": 15000,
      "dream_goal": 50000,
      "published_today": 2,
      "published_today_summary": "1 reel às 6h · 1 banner às 10h",
      "published_today_items": [
        {"title": "Reel · Tocantins", "detail": "Hoje, 6h", "status": "publicado"},
        {"title": "Banner · Novo Gama mais protegida", "detail": "Hoje, 10h", "status": "publicado"}
      ],
      "total_posts": 122,
      "scheduled_summary": "reel de amanhã, 30/12 às 6h",
      "scheduled_items": [
        {"title": "Reel de amanhã · 30/12, 6h", "detail": "Pauta a confirmar hoje à noite", "status": "agendado"},
        {"title": "Banner · amendoim de Copacabana", "detail": "Peça pronta, esperando seu “posta”", "status": "aguardando"}
      ],
      "best_reel": {"title": "bombeiros do Méier", "views": 104677},
      "rhythm_note": "Ritmo do dia: reel às 6h, banner local às 10h, banner nacional às 12h30 e fechamento às 18h30."
    }'::jsonb,
    '{updated_at}', to_jsonb(now())
  ))
on conflict (key) do nothing;
