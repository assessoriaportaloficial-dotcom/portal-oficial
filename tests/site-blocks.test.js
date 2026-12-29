import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { defaultSettings, defaultTopAds, normalizeBlocks, safeUrl } from '../src/site-blocks.js';

test('banco vazio/ausente mantém o site como hoje (fallback)', () => {
  for (const rows of [[], null, undefined, [{ key: 'top_ads', data: { items: [] } }]]) {
    const blocks = normalizeBlocks(rows);
    assert.deepEqual(blocks.topAds, defaultTopAds);
    assert.deepEqual(blocks.settings, defaultSettings);
    assert.deepEqual(blocks.mostReadSlugs, []);
    assert.deepEqual(blocks.videos, []);
  }
});

test('valores do banco são limpos: URL perigosa fora, ordem preservada', () => {
  const blocks = normalizeBlocks([
    { key: 'top_ads', data: { items: [
      { label: 'Cliente', image_url: 'https://exemplo.com/arte.jpg', alt: 'Arte', link_url: 'javascript:alert(1)', active: true },
      { label: 'Sem imagem', image_url: 'data:text/html,x', active: true },
    ] } },
    { key: 'most_read', data: { slugs: ['materia-paga', 'materia-paga', 'Slug Inválido!', 'outra-materia'] } },
    { key: 'videos', data: { items: [{ id: '123', title: 'Reel', url: 'https://www.instagram.com/reel/ABC/', views: '10' }] } },
    { key: 'settings', data: { ticker_label: 'AGORA', instagram_url: 'javascript:x', contact_email: 'invalido' } },
  ]);
  assert.equal(blocks.topAds.length, 1);
  assert.equal(blocks.topAds[0].link_url, '');
  assert.deepEqual(blocks.mostReadSlugs, ['materia-paga', 'outra-materia']);
  assert.equal(blocks.videos[0].cover_url, '/videos/todos/123.jpg');
  assert.equal(blocks.settings.ticker_label, 'AGORA');
  assert.equal(blocks.settings.instagram_url, defaultSettings.instagram_url);
  assert.equal(blocks.settings.contact_email, defaultSettings.contact_email);
  assert.equal(safeUrl('/anuncios/a.jpg'), '/anuncios/a.jpg');
  assert.equal(safeUrl('//evil.example/x'), '');
});

test('aba Instagram: fallback real e limpeza dos números/listas', async () => {
  const { defaultInstagram, normalizeInstagram } = await import('../src/site-blocks.js');
  assert.deepEqual(normalizeInstagram(null), defaultInstagram);
  // Fallback com itens reais de 29/12/2026, nunca placeholders genéricos.
  assert.deepEqual(defaultInstagram.published_today_items.map((item) => item.title),
    ['Reel · Tocantins', 'Banner · Novo Gama mais protegida']);
  assert.deepEqual(defaultInstagram.scheduled_items.map((item) => item.title),
    ['Reel de amanhã · 30/12, 6h', 'Banner · amendoim de Copacabana']);
  assert.equal(defaultInstagram.best_reel.views, 104677);
  const ig = normalizeInstagram({
    followers: '14100', followers_yesterday_night: -5, goal: 0,
    published_today_items: [{ title: 'Reel', detail: 'Hoje, 6h', status: 'x' }, { title: '' }],
    scheduled_items: 'não é lista',
    best_reel: { title: 'Méier', views: '104677' },
    updated_at: 'inválida',
  });
  assert.equal(ig.followers, 14100);
  assert.equal(ig.followers_yesterday_night, defaultInstagram.followers_yesterday_night);
  assert.equal(ig.goal, defaultInstagram.goal);
  assert.deepEqual(ig.published_today_items, [{ title: 'Reel', detail: 'Hoje, 6h', status: 'agendado' }]);
  assert.deepEqual(ig.scheduled_items, defaultInstagram.scheduled_items);
  assert.deepEqual(ig.best_reel, { title: 'Méier', views: 104677 });
  assert.equal(ig.updated_at, defaultInstagram.updated_at);
});

test('migration libera a chave instagram no CHECK de site_blocks', async () => {
  const sql = await readFile(new URL('../supabase/migrations/202612290001_site_blocks_instagram.sql', import.meta.url), 'utf8');
  assert.match(sql, /check \(key in \('top_ads', 'most_read', 'videos', 'settings', 'instagram'\)\)/);
});
