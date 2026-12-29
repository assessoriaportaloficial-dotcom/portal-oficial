// Blocos editáveis do site (painel -> tabela public.site_blocks -> site público).
// Tudo aqui tem fallback: se o banco estiver vazio, sem a tabela ou fora do ar,
// o site continua exatamente como está hoje.

export const defaultTopAds = [
  { label: 'Prefeitura de Novo Gama — cidade segura', image_url: '/anuncios/novo-gama-cidade-segura.jpg', alt: 'Prefeitura de Novo Gama: sétima cidade mais segura do Estado de Goiás', link_url: '', active: true },
  { label: 'Câmara Municipal de Novo Gama', image_url: '/anuncios/camara-novo-gama-v2.jpg', alt: 'Câmara Municipal de Novo Gama: transparência e compromisso para representar você', link_url: '', active: true },
  { label: 'SUA MARCA AQUI', image_url: '/anuncios/sua-marca-aqui.jpg', alt: 'Sua marca aqui: anuncie no Portal Oficial', link_url: '', active: true },
];

export const defaultSettings = {
  site_name: 'Portal Oficial',
  instagram_url: 'https://www.instagram.com/portal__oficial',
  youtube_url: 'https://www.youtube.com/@portaloficial-n1j',
  contact_email: 'assessoriaportaloficial@gmail.com',
  ticker_label: 'ÚLTIMAS',
};

// Só aceita https:// ou caminho do próprio site (/...). Qualquer outra coisa vira ''.
export function safeUrl(value) {
  const url = String(value ?? '').trim();
  if (/^https:\/\/[^\s"'<>]+$/i.test(url)) return url;
  if (/^\/(?!\/)[^\s"'<>]*$/.test(url)) return url;
  return '';
}

const text = (value, max = 300) => String(value ?? '').trim().slice(0, max);

export function normalizeTopAds(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const clean = items.map((item) => ({
    label: text(item?.label, 160),
    image_url: safeUrl(item?.image_url),
    alt: text(item?.alt, 300),
    link_url: safeUrl(item?.link_url),
    active: item?.active !== false,
  })).filter((item) => item.image_url);
  return clean.length ? clean : structuredClone(defaultTopAds);
}

export function normalizeMostRead(data) {
  const slugs = Array.isArray(data?.slugs) ? data.slugs : [];
  return [...new Set(slugs.map((slug) => text(slug, 240)).filter((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)))].slice(0, 5);
}

export function normalizeVideos(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.map((item) => ({
    id: text(item?.id, 40),
    title: text(item?.title, 200),
    url: safeUrl(item?.url),
    cover_url: safeUrl(item?.cover_url) || (item?.id ? `/videos/todos/${text(item.id, 40)}.jpg` : ''),
    views: Number.isFinite(Number(item?.views)) ? Number(item.views) : 0,
    active: item?.active !== false,
  })).filter((item) => item.url && item.title);
}

export function normalizeSettings(data) {
  const clean = { ...defaultSettings };
  if (text(data?.site_name, 80)) clean.site_name = text(data.site_name, 80);
  if (safeUrl(data?.instagram_url)) clean.instagram_url = safeUrl(data.instagram_url);
  if (safeUrl(data?.youtube_url)) clean.youtube_url = safeUrl(data.youtube_url);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(data?.contact_email, 160))) clean.contact_email = text(data.contact_email, 160);
  if (text(data?.ticker_label, 24)) clean.ticker_label = text(data.ticker_label, 24);
  return clean;
}

// Aba Instagram do painel (Victor aprovou a prévia em 2026-12-29).
// Os números vivem na chave "instagram" de site_blocks e são atualizados
// nas conferências do Muse ou editando no próprio painel. O Instagram não
// libera contador segundo a segundo nem a lista de agendados: o painel relê
// esta chave periodicamente e os agendados são registrados manualmente.
export const defaultInstagram = {
  followers: 14091,
  followers_yesterday_night: 14066,
  goal: 15000,
  dream_goal: 50000,
  published_today: 2,
  published_today_summary: '1 reel às 6h · 1 banner às 10h',
  published_today_items: [
    { title: 'Reel · Tocantins', detail: 'Hoje, 6h', status: 'publicado' },
    { title: 'Banner · Novo Gama mais protegida', detail: 'Hoje, 10h', status: 'publicado' },
  ],
  total_posts: 122,
  scheduled_summary: 'reel de amanhã, 30/12 às 6h',
  scheduled_items: [
    { title: 'Reel de amanhã · 30/12, 6h', detail: 'Pauta a confirmar hoje à noite', status: 'agendado' },
    { title: 'Banner · amendoim de Copacabana', detail: 'Peça pronta, esperando seu “posta”', status: 'aguardando' },
  ],
  best_reel: { title: 'bombeiros do Méier', views: 104677 },
  rhythm_note: 'Ritmo do dia: reel às 6h, banner local às 10h, banner nacional às 12h30 e fechamento às 18h30.',
  updated_at: '2026-12-29T15:06:30-03:00',
};

const nonNegativeInt = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
};

function normalizeInstagramItems(items, fallback) {
  if (!Array.isArray(items)) return structuredClone(fallback);
  return items.slice(0, 12).map((item) => ({
    title: text(item?.title, 160),
    detail: text(item?.detail, 200),
    status: ['publicado', 'agendado', 'aguardando'].includes(item?.status) ? item.status : 'agendado',
  })).filter((item) => item.title);
}

export function normalizeInstagram(data) {
  const clean = structuredClone(defaultInstagram);
  if (!data || typeof data !== 'object') return clean;
  clean.followers = nonNegativeInt(data.followers, clean.followers);
  clean.followers_yesterday_night = nonNegativeInt(data.followers_yesterday_night, clean.followers_yesterday_night);
  clean.goal = nonNegativeInt(data.goal, clean.goal) || clean.goal;
  clean.dream_goal = nonNegativeInt(data.dream_goal, clean.dream_goal) || clean.dream_goal;
  clean.published_today = nonNegativeInt(data.published_today, clean.published_today);
  clean.total_posts = nonNegativeInt(data.total_posts, clean.total_posts);
  if (text(data.published_today_summary, 200)) clean.published_today_summary = text(data.published_today_summary, 200);
  if (text(data.scheduled_summary, 200)) clean.scheduled_summary = text(data.scheduled_summary, 200);
  if (text(data.rhythm_note, 300)) clean.rhythm_note = text(data.rhythm_note, 300);
  clean.published_today_items = normalizeInstagramItems(data.published_today_items, clean.published_today_items);
  clean.scheduled_items = normalizeInstagramItems(data.scheduled_items, clean.scheduled_items);
  if (data.best_reel && typeof data.best_reel === 'object') {
    clean.best_reel = {
      title: text(data.best_reel.title, 160) || clean.best_reel.title,
      views: nonNegativeInt(data.best_reel.views, clean.best_reel.views),
    };
  }
  const updated = Date.parse(data.updated_at);
  if (Number.isFinite(updated)) clean.updated_at = new Date(updated).toISOString();
  return clean;
}

export function normalizeBlocks(rows) {
  const byKey = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.key) byKey[row.key] = row.data;
  }
  return {
    topAds: normalizeTopAds(byKey.top_ads),
    mostReadSlugs: normalizeMostRead(byKey.most_read),
    videos: normalizeVideos(byKey.videos),
    settings: normalizeSettings(byKey.settings),
  };
}

// Carrossel dos anúncios do topo (fade a cada 6s). Pode ser chamado de novo
// depois de trocar os slides: o timer antigo é cancelado.
export function initAdCarousels(root = document) {
  root.querySelectorAll('.ad-carousel').forEach((carousel) => {
    if (carousel._adTimer) { window.clearInterval(carousel._adTimer); carousel._adTimer = null; }
    const slides = [...carousel.querySelectorAll('.ad-slide')];
    slides.forEach((slide, index) => {
      slide.classList.toggle('is-active', index === 0);
      if (index === 0) slide.removeAttribute('aria-hidden');
      else slide.setAttribute('aria-hidden', 'true');
    });
    if (slides.length < 2) return;
    let current = 0;
    const advance = () => {
      slides[current].classList.remove('is-active');
      slides[current].setAttribute('aria-hidden', 'true');
      current = (current + 1) % slides.length;
      slides[current].classList.add('is-active');
      slides[current].removeAttribute('aria-hidden');
    };
    const start = () => { if (!carousel._adTimer) carousel._adTimer = window.setInterval(advance, 6000); };
    const stop = () => { window.clearInterval(carousel._adTimer); carousel._adTimer = null; };
    carousel._adStart = start;
    carousel._adStop = stop;
    start();
  });
}
