import { latest, publicSource, slugPattern } from './data.js';
import { initAdCarousels, normalizeBlocks } from '../site-blocks.js';
import { articleMarkup, articleMetadata, articlePath, categoryPath, coverMarkup, escapeHtml, metaMarkup, siteOrigin } from './markup.js';
import './news.css';

const source = publicSource(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
const pageSize = 12;
const get = (selector) => document.querySelector(selector);

function storyLink(item) {
  return `<a class="story-link" href="${articlePath(item.slug)}">${escapeHtml(item.title)}</a>`;
}

function newsCard(item) {
  const image = coverMarkup(item);
  return `
    <article class="news-card${image ? '' : ' no-cover'}">
      ${image}
      <div class="news-card-copy">
        <span>${escapeHtml(item.category_name)}</span>
        <h3>${storyLink(item)}</h3>
      </div>
    </article>`;
}

function renderTicker(items) {
  const track = get('#newsTickerTrack');
  if (!track || !items.length) return;
  const links = items.map((item) => `<a href="${articlePath(item.slug)}">${escapeHtml(item.title)}</a><span aria-hidden="true">•</span>`).join('');
  track.innerHTML = links + links;
  cancelAnimationFrame(track._tickerFrame);
  let offset = 0;
  let last = performance.now();
  const step = (now) => {
    const half = track.scrollWidth / 2;
    if (half > 0) {
      offset -= ((now - last) / 1000) * 70;
      if (-offset >= half) offset += half;
      track.style.transform = `translateX(${offset}px)`;
    }
    last = now;
    track._tickerFrame = requestAnimationFrame(step);
  };
  track._tickerFrame = requestAnimationFrame(step);
}

function nextHoliday() {
  const easter = (year) => {
    const a = year % 19, b = Math.floor(year / 100), cc = year % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(cc / 4), k = cc % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  };
  const national = (year) => {
    const pascoa = easter(year);
    const shift = (days) => { const d = new Date(pascoa); d.setDate(d.getDate() + days); return d; };
    return [
      [new Date(year, 0, 1), 'Confraternização Universal'],
      [shift(-47), 'Carnaval'],
      [shift(-2), 'Sexta-feira Santa'],
      [new Date(year, 3, 21), 'Tiradentes'],
      [new Date(year, 4, 1), 'Dia do Trabalhador'],
      [shift(60), 'Corpus Christi'],
      [new Date(year, 8, 7), 'Independência do Brasil'],
      [new Date(year, 9, 12), 'Nossa Senhora Aparecida'],
      [new Date(year, 10, 2), 'Finados'],
      [new Date(year, 10, 15), 'Proclamação da República'],
      [new Date(year, 10, 20), 'Dia da Consciência Negra'],
      [new Date(year, 11, 25), 'Natal'],
    ];
  };
  const local = {
    'Novo Gama': (year) => [[new Date(year, 11, 15), 'Aniversário de Novo Gama'], [new Date(year, 6, 28), 'Fundação da Cidade de Goiás (estadual)']],
    'Brasília': (year) => [[new Date(year, 3, 21), 'Aniversário de Brasília'], [new Date(year, 10, 30), 'Dia do Evangélico (DF)']],
    'Goiânia': (year) => [[new Date(year, 9, 24), 'Aniversário de Goiânia'], [new Date(year, 6, 28), 'Fundação da Cidade de Goiás (estadual)']],
    'São Paulo': (year) => [[new Date(year, 0, 25), 'Aniversário de São Paulo'], [new Date(year, 6, 9), 'Revolução Constitucionalista (estadual)']],
    'Rio de Janeiro': (year) => [[new Date(year, 2, 1), 'Aniversário do Rio de Janeiro'], [new Date(year, 3, 23), 'Dia de São Jorge (estadual)']],
    'Curitiba': (year) => [[new Date(year, 2, 29), 'Aniversário de Curitiba']],
  };
  const cities = ['Brasil', ...Object.keys(local)];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const section = get('#holidaySection');
  const render = (city, expanded = false) => {
    const years = [today.getFullYear(), today.getFullYear() + 1];
    let all = years.flatMap((year) => [...national(year), ...(local[city] ? local[city](year) : [])]);
    const seen = new Set();
    all = all.filter(([date, name]) => {
      const key = `${date.toDateString()}${name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return date >= today;
    }).sort((x, y) => x[0] - y[0]);
    const [date, name] = all[0];
    const days = Math.round((date - today) / 86400000);
    const when = days === 0 ? 'é hoje!' : days === 1 ? 'é amanhã!' : `faltam ${days} dias`;
    const label = date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
    const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' });
    const list = expanded ? `<ul class="holiday-list">${all.slice(0, 14).map(([d, n]) => `<li><strong>${d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</strong> ${n} <span>${d.toLocaleDateString('pt-BR', { weekday: 'long' })}</span></li>`).join('')}</ul>` : '';
    section.innerHTML = `
      <h2>Saiba qual o próximo feriado nacional</h2>
      <div class="holiday-tabs">${cities.map((item) => `<button type="button" data-city="${item}" class="${item === city ? 'is-active' : ''}">${item}</button>`).join('')}<button type="button" data-more="1" class="holiday-more">${expanded ? 'ver menos' : 'veja mais feriados ↗'}</button></div>
      <p>próximo feriado ${city === 'Brasil' ? 'nacional' : `em ${city}`} é</p>
      <strong class="holiday-date">${label}</strong>
      <span class="holiday-name">${name} • ${weekday} • ${when}</span>
      ${list}`;
    section.querySelectorAll('[data-city]').forEach((button) => button.addEventListener('click', () => render(button.dataset.city, expanded)));
    section.querySelector('[data-more]').addEventListener('click', () => render(city, !expanded));
  };
  render('Brasil');
}

// Blocos editáveis no painel (site_blocks). Banco vazio/ausente/fora do ar
// = site exatamente como hoje (fallback em src/site-blocks.js).
let blocksPromise = null;
function loadBlocks() {
  blocksPromise ??= source.blocks().then(normalizeBlocks).catch(() => normalizeBlocks([]));
  return blocksPromise;
}

async function applyBlocks() {
  const blocks = await loadBlocks();
  const activeAds = blocks.topAds.filter((ad) => ad.active);
  if (activeAds.length) {
    document.querySelectorAll('.ad-carousel').forEach((carousel) => {
      carousel.innerHTML = activeAds.map((ad, index) => {
        const img = `<img class="ad-slide${index === 0 ? ' is-active' : ''}" src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.alt || ad.label)}"${index === 0 ? '' : ' aria-hidden="true"'} />`;
        return ad.link_url
          ? `<a class="ad-slide-link" href="${escapeHtml(ad.link_url)}" target="_blank" rel="noopener noreferrer sponsored">${img}</a>`
          : img;
      }).join('');
    });
    initAdCarousels();
  }
  const label = get('.ticker-label');
  if (label && blocks.settings.ticker_label) label.textContent = blocks.settings.ticker_label;
  document.querySelectorAll('a[href*="instagram.com/portal__oficial"]').forEach((a) => { a.href = blocks.settings.instagram_url; });
  document.querySelectorAll('a[href*="youtube.com/@portaloficial"]').forEach((a) => { a.href = blocks.settings.youtube_url; });
  return blocks;
}

async function loadVideos() {
  try {
    const blocks = await loadBlocks();
    let videos = blocks.videos.filter((video) => video.active);
    if (!videos.length) {
      const response = await fetch('/videos/todos.json');
      if (!response.ok) return;
      videos = (await response.json()).map((video) => ({
        ...video, cover_url: `/videos/todos/${video.id}.jpg`,
      }));
    }
    get('#videosGrid').innerHTML = videos.map((video) => `
      <a href="${escapeHtml(video.url)}" target="_blank" rel="noopener noreferrer">
        <img src="${escapeHtml(video.cover_url)}" alt="${escapeHtml(video.title)}" loading="lazy" />
        <span class="play"></span><strong>${escapeHtml(video.title)}</strong>
      </a>`).join('');
  } catch { /* mantém bloco vazio */ }
}

async function renderMostRead(fallbackItems) {
  const render = (items) => {
    get('#mostRead').innerHTML = `<h2>Mais lidas</h2><ol>${items.map((item) => `<li>${storyLink(item)}</li>`).join('')}</ol>`;
  };
  render(fallbackItems);
  try {
    const { mostReadSlugs } = await loadBlocks();
    if (!mostReadSlugs.length) return; // sem ordem definida no painel: recentes, como hoje
    const chosen = (await Promise.all(mostReadSlugs.map((slug) => source.article(slug).catch(() => null))))
      .filter(Boolean).map((item) => ({ slug: item.slug, title: item.title }));
    if (chosen.length) render(chosen);
  } catch { /* mantém o fallback */ }
}

function renderHome(items, featured) {
  const lead = featured?.id ? featured : items[0];
  const secondary = items.filter((item) => item.id !== lead?.id);
  const featuredSection = get('#featuredSection');
  featuredSection.hidden = !lead;
  if (lead) {
    const cover = coverMarkup(lead, { eager: true });
    const first = secondary[0];
    const firstImage = first && coverMarkup(first);
    featuredSection.innerHTML = `
      <article class="featured-card${cover ? '' : ' no-cover'}">
        ${cover ? `<div class="featured-image">${cover}</div>` : ''}
        <div class="featured-copy">
          <span class="eyebrow">${escapeHtml(lead.category_name)}</span>
          <h1>${storyLink(lead)}</h1>
          ${lead.summary || lead.subtitle ? `<p>${escapeHtml(lead.summary || lead.subtitle)}</p>` : ''}
        </div>
      </article>
      ${first ? `<div class="headline-list">
        <article class="${firstImage ? '' : 'no-cover'}">
          ${firstImage}
          <div><span>${escapeHtml(first.category_name)}</span><h2>${storyLink(first)}</h2></div>
        </article>
        <ul class="related-headlines">${secondary.slice(1, 3).map((item) => `<li>${storyLink(item)}</li>`).join('')}</ul>
      </div>` : ''}
    `;
  }
  get('#newsGrid').innerHTML = secondary.length
    ? secondary.slice(0, 4).map(newsCard).join('')
    : '<p class="empty-state">Nenhuma outra notícia publicada.</p>';

  renderMostRead([lead, ...secondary].filter(Boolean).slice(0, 5));
  nextHoliday();
  loadVideos();
  get('#homePage').hidden = false;
}

function listingLink(route, page) {
  const path = route.kind === 'search' ? '/busca' : categoryPath(route.slug);
  const query = new URLSearchParams();
  if (route.terms) query.set('q', route.terms);
  if (page > 1) query.set('pagina', page);
  return query.size ? `${path}?${query}` : path;
}

function renderListing(route, category, items) {
  const title = category?.name ?? 'Resultados da busca';
  const search = route.kind === 'search';
  const shownItems = items.slice(0, pageSize);
  const lead = !search && route.page === 1 ? shownItems.shift() : null;
  const feature = get('#categoryFeature');
  feature.hidden = !lead;
  if (lead) {
    const cover = coverMarkup(lead, { eager: true });
    feature.classList.toggle('no-cover', !cover);
    feature.innerHTML = `${cover}<div class="category-feature-copy">
      <span>${escapeHtml(lead.category_name)}</span>
      <h2>${storyLink(lead)}</h2>
      ${lead.summary || lead.subtitle ? `<p>${escapeHtml(lead.summary || lead.subtitle)}</p>` : ''}
    </div>`;
  }

  get('#categoryTitle').textContent = title.toLocaleUpperCase('pt-BR');
  get('#categoryBreadcrumb').textContent = title;
  get('#categoryNewsGrid').innerHTML = shownItems.map(newsCard).join('');
  const empty = get('#categoryEmpty');
  empty.hidden = Boolean(items.length);
  empty.textContent = search ? 'Nenhuma notícia encontrada para esta busca.' : 'Nenhuma notícia publicada nesta página.';
  const pagination = get('#newsPagination');
  pagination.hidden = route.page === 1 && items.length <= pageSize;
  pagination.innerHTML = `
    ${route.page > 1 ? `<a href="${escapeHtml(listingLink(route, route.page - 1))}" rel="prev">Anterior</a>` : ''}
    <span>Página ${route.page}</span>
    ${items.length > pageSize ? `<a href="${escapeHtml(listingLink(route, route.page + 1))}" rel="next">Próxima</a>` : ''}`;
  get('#categoryPage').hidden = false;
}

const staticPages = {
  sobre: {
    title: 'Sobre',
    body: `<p>O Portal Oficial é um portal de notícias brasileiro que cobre Política, Cidade, Segurança e Eventos, com atenção especial ao Distrito Federal, a Goiás e ao Entorno, e notícias de todo o Brasil.</p><p>Publicamos matérias próprias, apuradas em fontes oficiais e imprensa confiável, todos os dias. Nosso compromisso é informar com rapidez e responsabilidade: fato confirmado, suspeito tratado como suspeito e espaço aberto para posicionamento de quem é citado.</p><p>Acompanhe também no Instagram <a href="https://www.instagram.com/portal__oficial" target="_blank" rel="noopener noreferrer">@portal__oficial</a>.</p>`,
  },
  contato: {
    title: 'Contato',
    body: `<p>Envie informações, denúncias, sugestões de pauta, fotos e vídeos pelo nosso WhatsApp oficial: <a href="https://wa.me/5561993273737" target="_blank" rel="noopener noreferrer"><strong>(61) 99327-3737</strong></a>.</p><p>Você também pode falar com a redação pelo e-mail <a href="mailto:assessoriaportaloficial@gmail.com">assessoriaportaloficial@gmail.com</a> ou pelo Direct do Instagram <a href="https://www.instagram.com/portal__oficial" target="_blank" rel="noopener noreferrer">@portal__oficial</a>.</p><p>Para anunciar no Portal Oficial, chame no WhatsApp ou envie e-mail com o assunto “Anuncie aqui”. Respondemos em horário comercial.</p>`,
  },
  privacidade: {
    title: 'Política de Privacidade',
    body: `<p>O Portal Oficial (www.oportaloficial.com.br) coleta apenas dados necessários ao funcionamento do site, como registros técnicos de acesso e, se você ativar, a assinatura de notificações.</p><p>Terceiros, incluindo o Google, podem usar cookies para exibir anúncios com base nas suas visitas a este e a outros sites; você pode desativar a publicidade personalizada nas <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">Configurações de anúncios do Google</a>.</p><p>Usamos um contador próprio e anônimo de audiência: um identificador aleatório guardado no seu navegador, sem nome ou e-mail, para saber quantas pessoas leem o portal e quais matérias são mais acessadas. Cookies também podem ser usados para medir audiência e melhorar o conteúdo. Não vendemos seus dados pessoais. Você pode bloquear cookies no seu navegador; partes do site podem não funcionar sem eles.</p><p>Para exercer direitos sobre seus dados (acesso, correção, exclusão), escreva para <a href="mailto:assessoriaportaloficial@gmail.com">assessoriaportaloficial@gmail.com</a>. Esta política pode ser atualizada; a versão vigente é a publicada nesta página.</p>`,
  },
};

function readRoute() {
  const { pathname, hash, search } = window.location;
  const path = pathname.replace(/\/$/, '');
  const query = new URLSearchParams(search);
  const rawPage = Number(query.get('pagina'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100000) : 1;
  if (path === '/busca') return { kind: 'search', terms: (query.get('q') ?? '').trim().slice(0, 120), page };
  if (path === '/ultimas-noticias') return { kind: 'category', slug: latest.slug, page };
  if (staticPages[path.slice(1)]) return { kind: 'static', slug: path.slice(1) };
  const [, prefix, slug] = path.split('/');
  if (slug && slugPattern.test(slug) && path === `/${prefix}/${slug}`) {
    if (prefix === 'noticia') return { kind: 'article', slug };
    if (prefix === 'editoria') return { kind: 'category', slug, page };
  }
  if (!path) {
    const legacy = /^#\/?([a-z0-9-]+)\/?$/.exec(hash);
    if (legacy) return { kind: 'category', slug: legacy[1], page };
    return { kind: 'home' };
  }
  return { kind: 'missing' };
}

function readPreloadedStory() {
  const element = get('#public-story-data');
  if (!element) return null;
  try {
    return JSON.parse(element.textContent);
  } catch {
    return null;
  } finally {
    element.remove();
  }
}

export function mountPublicNews(closePanels) {
  const status = get('#publicStatus');
  const searchInput = get('#searchInput');
  let revision = 0;
  let preloaded = readPreloadedStory();

  function setStatus(text, { retry = false, home = false } = {}) {
    status.textContent = text;
    status.hidden = !text;
    if (!retry && !home) return;
    const control = document.createElement(home ? 'a' : 'button');
    if (home) {
      control.href = '/';
      control.textContent = 'Página inicial';
    } else {
      control.type = 'button';
      control.textContent = 'Tentar novamente';
      control.addEventListener('click', renderRoute);
    }
    status.append(' ', control);
  }

  function renderNavigation(categories, route) {
    const markup = [latest, ...categories.filter((category) => category.show_in_menu && category.slug !== latest.slug)]
      .filter((category) => slugPattern.test(category.slug))
      .map((category) => `<a href="${categoryPath(category.slug)}"${route.kind === 'category' && category.slug === route.slug ? ' aria-current="page"' : ''}>${escapeHtml(category.name)}</a>`)
      .join('');
    for (const nav of document.querySelectorAll('#categoryNav, #mobilePanel nav')) nav.innerHTML = markup;
  }

  function clearStoryMeta() {
    for (const meta of document.head.querySelectorAll('[data-story-meta]')) meta.remove();
  }

  function renderMissing() {
    document.title = 'Página não encontrada | Portal Oficial';
    setStatus('Página não encontrada. Esta notícia ou editoria pode ter sido removida ou ainda não estar publicada.', { home: true });
  }

  async function renderRoute() {
    const current = ++revision;
    const route = readRoute();
    const snapshot = preloaded?.slug === route.slug && route.kind === 'article' ? preloaded : null;
    preloaded = null;
    const isCurrent = () => revision === current;
    for (const id of ['#homePage', '#categoryPage', '#articlePage', '#staticPage']) get(id).hidden = true;
    clearStoryMeta();
    searchInput.value = route.terms ?? '';
    document.title = 'Portal Oficial | Notícias';
    setStatus('Carregando notícias…');

    source.list({ limit: 6 }).then((items) => { if (isCurrent()) renderTicker(items); }).catch(() => {});
    const categories = source.categories().then((items) => {
      if (isCurrent()) renderNavigation(items, route);
      return items;
    }).catch(() => {
      if (isCurrent() && !get('#categoryNav').children.length) renderNavigation([], route);
      return null;
    });

    try {
      if (route.kind === 'static') {
        const page = staticPages[route.slug];
        const staticPage = get('#staticPage');
        staticPage.innerHTML = `<h1>${page.title}</h1>${page.body}`;
        staticPage.hidden = false;
        document.title = `${page.title} | Portal Oficial`;
      } else if (route.kind === 'home') {
        const [items, [featured]] = await Promise.all([source.list({ limit: 6 }), source.list({ limit: 1, featured: true })]);
        if (!isCurrent()) return;
        renderHome(items, featured);
      } else if (route.kind === 'article') {
        const story = snapshot ?? await source.article(route.slug);
        if (!isCurrent()) return;
        if (!story) return renderMissing();
        const articlePage = get('#articlePage');
        articlePage.innerHTML = articleMarkup(story);
        articlePage.hidden = false;
        const metadata = articleMetadata(story, siteOrigin);
        document.title = `${metadata.title} | Portal Oficial`;
        document.head.insertAdjacentHTML('beforeend', metaMarkup(metadata));
      } else if (route.kind === 'search' || route.kind === 'category') {
        let category = route.slug === latest.slug ? latest : null;
        if (route.kind === 'category' && !category) {
          const items = await categories;
          if (!isCurrent()) return;
          if (!items) throw new Error('Categories unavailable');
          category = items.find((item) => item.slug === route.slug);
          if (!category) return renderMissing();
        }
        const items = route.kind === 'search' && !route.terms ? [] : await source.list({
          category: category?.id, terms: route.terms, limit: pageSize + 1, offset: (route.page - 1) * pageSize,
        });
        if (!isCurrent()) return;
        document.title = `${category?.name ?? 'Resultados da busca'} | Portal Oficial`;
        renderListing(route, category, items);
      } else {
        return renderMissing();
      }
      setStatus('');
    } catch {
      if (isCurrent()) setStatus('Não foi possível carregar as notícias. Tente novamente.', { retry: true });
    }
  }

  function navigate(url) {
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    closePanels();
    window.scrollTo(0, 0);
    renderRoute();
  }

  get('#searchForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const terms = searchInput.value.trim().slice(0, 120);
    if (!terms) {
      searchInput.focus();
      return;
    }
    const url = new URL('/busca', window.location.origin);
    url.searchParams.set('q', terms);
    navigate(url);
  });
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== window.location.origin || url.pathname.startsWith('/admin')) return;
    if (!/^\/(?:$|noticia\/|editoria\/|ultimas-noticias\/?$|busca\/?$|sobre\/?$|contato\/?$|privacidade\/?$)/.test(url.pathname)) return;
    event.preventDefault();
    navigate(url);
  });
  window.addEventListener('popstate', () => {
    closePanels();
    renderRoute();
  });
  applyBlocks().catch(() => {});
  renderRoute();
}
