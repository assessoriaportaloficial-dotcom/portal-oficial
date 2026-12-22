-- Blocos editáveis do site pelo painel (2026-12-22):
-- Anúncios do topo, Mais lidas, Vídeos e Configurações.
-- Uma tabela mínima chave/valor: público lê, só admin (profiles.role='admin') escreve.
-- Idempotente: pode rodar de novo sem apagar nada (seed usa ON CONFLICT DO NOTHING).

create table if not exists public.site_blocks (
  key text primary key check (key in ('top_ads', 'most_read', 'videos', 'settings')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null
);

alter table public.site_blocks enable row level security;
revoke all on public.site_blocks from public, anon, authenticated;
grant select on public.site_blocks to anon, authenticated;
grant insert, update, delete on public.site_blocks to authenticated;

drop policy if exists site_blocks_public_read on public.site_blocks;
create policy site_blocks_public_read on public.site_blocks
for select to anon, authenticated using (true);

drop policy if exists site_blocks_admin_insert on public.site_blocks;
create policy site_blocks_admin_insert on public.site_blocks
for insert to authenticated
with check ((select cms_private.has_cms_permission('admin')));

drop policy if exists site_blocks_admin_update on public.site_blocks;
create policy site_blocks_admin_update on public.site_blocks
for update to authenticated
using ((select cms_private.has_cms_permission('admin')))
with check ((select cms_private.has_cms_permission('admin')));

drop policy if exists site_blocks_admin_delete on public.site_blocks;
create policy site_blocks_admin_delete on public.site_blocks
for delete to authenticated
using ((select cms_private.has_cms_permission('admin')));

drop trigger if exists site_blocks_updated_at on public.site_blocks;
create trigger site_blocks_updated_at before update on public.site_blocks
for each row execute function cms_private.set_updated_at();

-- Valores atuais do site como ponto de partida (não sobrescreve edições futuras).
insert into public.site_blocks (key, data) values
  ('top_ads', '{"items":[
    {"label":"Prefeitura de Novo Gama — cidade segura","image_url":"/anuncios/novo-gama-cidade-segura.jpg","alt":"Prefeitura de Novo Gama: sétima cidade mais segura do Estado de Goiás","link_url":"","active":true},
    {"label":"Câmara Municipal de Novo Gama","image_url":"/anuncios/camara-novo-gama-v2.jpg","alt":"Câmara Municipal de Novo Gama: transparência e compromisso para representar você","link_url":"","active":true},
    {"label":"SUA MARCA AQUI","image_url":"/anuncios/sua-marca-aqui.jpg","alt":"Sua marca aqui: anuncie no Portal Oficial","link_url":"","active":true}
  ]}'::jsonb),
  ('most_read', '{"slugs":[]}'::jsonb),
  ('videos', '{"items":[]}'::jsonb),
  ('settings', '{"site_name":"Portal Oficial","instagram_url":"https://www.instagram.com/portal__oficial","youtube_url":"https://www.youtube.com/@portaloficial-n1j","contact_email":"assessoriaportaloficial@gmail.com","ticker_label":"ÚLTIMAS"}'::jsonb)
on conflict (key) do nothing;
