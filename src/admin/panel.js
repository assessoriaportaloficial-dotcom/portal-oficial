import { supabase } from '../supabase.js';
import { defaultInstagram, defaultSettings, defaultTopAds, normalizeInstagram, normalizeMostRead, normalizeSettings, normalizeTopAds, normalizeVideos } from '../site-blocks.js';
import './panel.css';

const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
});

export function statusLabel(article) {
  if (article.visible_at && Date.parse(article.visible_at) <= Date.now()) return 'Publicada';
  return { draft: 'Rascunho', in_review: 'Em revisão', scheduled: 'Agendada', published: 'Publicada' }[article.status];
}

function append(parent, tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function button(parent, label, onClick) {
  const element = append(parent, 'button', label);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

const ANALYTICS_URL = 'https://analytics.google.com';

// Audiência: contador próprio do Portal (escolha do Victor em 2026-12-26).
// O site registra cada página aberta em public.page_views e esta função lê só
// os totais pela RPC audience_stats (equipe logada). O Google Analytics
// (G-PY1ZC3FW6V, desde 2026-12-22) segue como relatório detalhado à parte.
// Se a leitura falhar, connected=false e valores nulos — nenhum número inventado.
async function fetchAudience() {
  try {
    const { data, error } = await supabase.rpc('audience_stats');
    if (error || !data) throw error || new Error('sem dados de audiência');
    return {
      connected: true,
      activeNow: data.active_now ?? 0,
      visitorsToday: data.visitors_today ?? 0,
      visitorsTotal: data.visitors_total ?? 0,
      pageviewsToday: data.pageviews_today ?? 0,
      pageviewsTotal: data.pageviews_total ?? 0,
      topArticle: data.top_article_title || '—',
      topArticleViews: data.top_article_views ?? 0,
    };
  } catch {
    return {
      connected: false,
      activeNow: null,
      visitorsToday: null,
      visitorsTotal: null,
      pageviewsToday: null,
      pageviewsTotal: null,
      topArticle: null,
      topArticleViews: null,
    };
  }
}

async function loadCategories() {
  const { data, error } = await supabase.from('categories')
    .select('id, name, slug, active, show_in_menu, menu_order').order('menu_order').order('name');
  if (error) throw error;
  return data;
}

export function mountEditorialPanel(root, { user, profile }) {
  root.innerHTML = `
    <div class="cms-shell">
      <aside class="cms-sidebar">
        <div class="cms-brand">PORTAL <span>OFICIAL</span></div>
        <div class="cms-brand-sub" id="cms-greeting">Painel administrativo</div>
        <nav class="cms-nav" aria-label="Área editorial"></nav>
      </aside>
      <div class="cms-main">
        <p class="cms-message" role="status"></p>
        <div class="cms-screen"></div>
      </div>
    </div>
  `;

  const navigation = root.querySelector('nav');
  const message = root.querySelector('.cms-message');
  const screen = root.querySelector('.cms-screen');
  const admin = profile.role === 'admin';
  const roleLabel = { admin: 'Administrador', editor: 'Editor', journalist: 'Jornalista' }[profile.role] || 'Equipe';
  const displayName = profile.full_name || profile.name || '';
  root.querySelector('#cms-greeting').textContent = displayName ? `Olá, ${displayName} · ${roleLabel}` : roleLabel;
  let page = 0;
  let revision = 0;
  let cleanup;
  let busy = false;
  const filters = { q: '', status: '', category: '' };
  function markNav(label) {
    for (const b of navigation.querySelectorAll('button')) b.classList.toggle('is-active', b.textContent === label);
  }

  function changeScreen(load, { confirmDiscard = true } = {}) {
    if (busy || (confirmDiscard && cleanup?.dirty() && !window.confirm('Descartar alterações sem salvar?'))) return;
    cleanup?.destroy();
    cleanup = null;
    const current = ++revision;
    screen.replaceChildren();
    message.textContent = 'Carregando…';
    const active = () => current === revision;
    load(active).catch(() => {
      if (active()) message.textContent = 'Não foi possível carregar esta área. Tente novamente.';
    });
  }

  function ArticleList(items, detail, parent = screen) {
    const list = append(parent, 'ul');
    list.className = 'cms-list';
    for (const article of items) {
      const row = append(list, 'li');
      const label = append(row, 'div');
      button(label, article.title, () => openArticle(article.id)).className = 'cms-text-button';
      const date = article.visible_at || article.created_at;
      append(label, 'small', dateFormat.format(new Date(date)));
      const status = statusLabel(article);
      const pill = append(row, 'span', detail && article.featured ? `${status} · Destaque` : status);
      pill.className = `cms-status is-${{ Publicada: 'published', Agendada: 'scheduled', Rascunho: 'draft', 'Em revisão': 'review' }[status] || 'draft'}`;
    }
  }

  async function renderWeekChart(active) {
    try {
      const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        days.push({ key: dayKey.format(d), label: new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short' }).format(d).replace('.', ''), total: 0 });
      }
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const { data, error } = await supabase.from('articles')
        .select('created_at, visible_at').gte('created_at', since).limit(1000);
      if (!active() || error || !data) return;
      for (const a of data) {
        const day = days.find((d) => d.key === dayKey.format(new Date(a.visible_at || a.created_at)));
        if (day) day.total++;
      }
      const max = Math.max(1, ...days.map((d) => d.total));
      const card = append(screen, 'section'); card.className = 'cms-panel-card';
      append(card, 'h2', 'Matérias por dia');
      const chart = append(card, 'div'); chart.className = 'cms-chart';
      days.forEach((d, i) => {
        const col = append(chart, 'div'); col.className = 'cms-chart-col';
        append(col, 'strong', String(d.total));
        const bar = append(col, 'div');
        bar.className = `cms-chart-bar${i === days.length - 1 ? ' is-today' : ''}`;
        bar.style.height = `${Math.max(4, Math.round((d.total / max) * 100))}%`;
        append(col, 'small', d.label);
      });
      append(card, 'p', 'últimos 7 dias').className = 'cms-chart-note';
    } catch { /* gráfico é opcional: sem ele, o painel segue normal */ }
  }

  function audienceCards(parent, audience) {
    const cards = append(parent, 'dl');
    cards.className = 'cms-stats cms-audience-stats';
    const pending = 'contador ligando';
    for (const [label, value, sub, isText] of [
      ['Visitantes agora', audience.activeNow, audience.connected ? 'nos últimos 30 minutos' : pending, false],
      ['Visitantes hoje', audience.visitorsToday, audience.connected ? `${audience.pageviewsToday} páginas abertas hoje` : pending, false],
      ['Total de visitantes', audience.visitorsTotal, audience.connected ? 'desde 26/12/2026, no contador próprio' : pending, false],
      ['Matéria mais lida', audience.topArticle, audience.connected && audience.topArticleViews ? `${audience.topArticleViews} acessos no contador próprio` : audience.connected ? 'ainda sem matéria acessada' : pending, true],
    ]) {
      const card = append(cards, 'div');
      append(card, 'dt', label);
      const dd = append(card, 'dd', value === null || value === undefined ? '—' : String(value));
      if (isText) dd.className = 'is-text';
      const note = append(card, 'small', sub); note.className = 'cms-stat-sub';
    }
    return cards;
  }

  function analyticsButton(parent, label = 'Abrir Google Analytics') {
    const link = append(parent, 'a', label);
    link.href = ANALYTICS_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'cms-primary-link';
    return link;
  }

  function audience() {
    changeScreen(async (active) => {
      const data = await fetchAudience();
      if (!active()) return;
      message.textContent = '';
      markNav('Audiência');
      const head = append(screen, 'div'); head.className = 'cms-head';
      append(head, 'h2', 'Audiência');
      analyticsButton(head);
      audienceCards(screen, data);
      const card = append(screen, 'section'); card.className = 'cms-panel-card';
      append(card, 'h2', 'Contador próprio do Portal');
      append(card, 'p', data.connected
        ? 'Estes números são do contador próprio do Portal, ligado em 26/12/2026: cada página aberta no site entra aqui na hora, sem nome nem e-mail do visitante. “Visitantes agora” conta quem abriu alguma página nos últimos 30 minutos.'
        : 'O contador próprio do Portal está ligando. Se os números não aparecerem em alguns minutos, avise para conferirmos.');
      append(card, 'p', 'O Google Analytics continua contando desde 22/12/2026 como relatório detalhado: origem das visitas, cidades e aparelhos.');
      const actions = append(card, 'div'); actions.className = 'cms-actions';
      analyticsButton(actions, 'Ver números no Analytics');
    });
  }

  // Aba Instagram (prévia aprovada pelo Victor em 2026-12-29).
  // Números na chave "instagram" de site_blocks, relidos a cada 60s com a aba
  // aberta. Não é segundo a segundo: o Instagram não libera isso, nem a lista
  // de agendados — por isso os agendados são registrados aqui manualmente.
  function instagram(notice = '') {
    changeScreen(async (active) => {
      const number = new Intl.NumberFormat('pt-BR');
      const statusLabels = { publicado: 'Publicado', agendado: 'Agendado', aguardando: 'Aguardando aprovação' };
      let dirty = false;
      let timer = null;
      cleanup = {
        dirty: () => dirty,
        destroy() { if (timer) window.clearInterval(timer); },
      };

      const updatedLabel = (iso) => {
        const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
        if (!Number.isFinite(minutes) || minutes < 1) return 'Atualizado agora há pouco · atualiza automaticamente';
        if (minutes === 1) return 'Atualizado há 1 min · atualiza automaticamente';
        if (minutes < 60) return `Atualizado há ${minutes} min · atualiza automaticamente`;
        const hours = Math.round(minutes / 60);
        return `Atualizado há ${hours} h · atualiza automaticamente`;
      };
      const itemsToText = (items) => items.map((item) => `${item.title} | ${item.detail} | ${item.status}`).join('\n');
      const textToItems = (value) => value.split('\n').map((line) => {
        const [title = '', detail = '', status = 'agendado'] = line.split('|').map((part) => part.trim());
        return { title, detail, status: ['publicado', 'agendado', 'aguardando'].includes(status) ? status : 'agendado' };
      }).filter((item) => item.title);

      async function render() {
        const { data, missing } = await loadBlock('instagram');
        if (!active()) return;
        const ig = data ? normalizeInstagram(data) : structuredClone(defaultInstagram);
        screen.replaceChildren();
        message.textContent = notice;
        markNav('Instagram');

        const head = append(screen, 'div'); head.className = 'cms-head cms-ig-head';
        const titleWrap = append(head, 'div');
        append(titleWrap, 'h2', 'Instagram');
        append(titleWrap, 'p', '@portal__oficial · conta verificada').className = 'cms-ig-handle';
        const updated = append(head, 'p'); updated.className = 'cms-ig-updated';
        append(updated, 'span').className = 'cms-ig-dot';
        append(updated, 'span', updatedLabel(ig.updated_at));

        if (missing) {
          append(screen, 'p', 'Esta tela ainda não está ligada ao banco: falta rodar o SQL da tabela site_blocks no Supabase (uma vez só). Os números abaixo são os conferidos em 29/12/2026; o botão Salvar fica desligado até o SQL ser aplicado.').className = 'cms-block-warning';
        }

        const hero = append(screen, 'section'); hero.className = 'cms-panel-card cms-ig-hero';
        append(hero, 'p', 'SEGUIDORES').className = 'cms-ig-kicker';
        const counter = append(hero, 'div'); counter.className = 'cms-ig-counter';
        append(counter, 'strong', number.format(ig.followers));
        const delta = ig.followers - ig.followers_yesterday_night;
        const deltaEl = append(counter, 'span', `${delta >= 0 ? '▲ +' : '▼ '}${number.format(delta)} desde ontem à noite`);
        deltaEl.className = delta >= 0 ? 'cms-ig-delta' : 'cms-ig-delta is-down';
        append(hero, 'p', 'Contador do perfil, atualizado de tempos em tempos com o painel aberto').className = 'cms-ig-note';
        const pct = Math.min(100, (ig.followers / ig.goal) * 100);
        const bar = append(hero, 'div'); bar.className = 'cms-ig-bar';
        bar.setAttribute('role', 'progressbar');
        bar.setAttribute('aria-valuenow', String(Math.round(pct)));
        bar.setAttribute('aria-valuemin', '0');
        bar.setAttribute('aria-valuemax', '100');
        append(bar, 'span').style.width = `${pct}%`;
        const goalRow = append(hero, 'div'); goalRow.className = 'cms-ig-goal';
        const missingGoal = ig.goal - ig.followers;
        append(goalRow, 'strong', missingGoal > 0
          ? `Faltam ${number.format(missingGoal)} para os ${number.format(ig.goal / 1000)} mil`
          : `Meta de ${number.format(ig.goal / 1000)} mil batida! 🎉`);
        append(goalRow, 'small', `${pct.toFixed(1).replace('.', ',')}% da meta · sonho maior: ${number.format(ig.dream_goal / 1000)} mil`);

        const scheduledCount = ig.scheduled_items.filter((item) => item.status === 'agendado').length;
        const cards = append(screen, 'dl'); cards.className = 'cms-stats cms-ig-stats';
        for (const [label, value, sub] of [
          ['Publicados hoje', ig.published_today, ig.published_today_summary],
          ['Total no perfil', ig.total_posts, 'publicações no feed'],
          ['Agendados registrados', scheduledCount, ig.scheduled_summary],
          ['Melhor reel da semana', number.format(ig.best_reel.views), `visualizações · ${ig.best_reel.title}`],
        ]) {
          const card = append(cards, 'div');
          append(card, 'dt', label);
          append(card, 'dd', String(value));
          append(card, 'small', sub).className = 'cms-stat-sub';
        }

        const lists = append(screen, 'div'); lists.className = 'cms-ig-lists';
        const listCard = (title, items, note) => {
          const card = append(lists, 'section'); card.className = 'cms-panel-card';
          append(card, 'h2', title);
          const list = append(card, 'ul'); list.className = 'cms-list cms-ig-list';
          if (!items.length) append(list, 'li', 'Nada registrado no momento.');
          for (const item of items) {
            const row = append(list, 'li');
            const info = append(row, 'div');
            append(info, 'strong', item.title);
            if (item.detail) append(info, 'small', item.detail);
            const pill = append(row, 'span', statusLabels[item.status] || item.status);
            pill.className = `cms-ig-pill is-${item.status}`;
          }
          if (note) append(card, 'p', note).className = 'cms-ig-note';
        };
        listCard('Próximos conteúdos', ig.scheduled_items,
          'Os agendados são registrados aqui quando a gente programa. O Instagram não libera a lista de agendados dele, então esta é a nossa lista oficial.');
        listCard('Hoje no perfil', ig.published_today_items, ig.rhythm_note);

        const form = append(screen, 'form'); form.className = 'cms-form';
        const fields = append(form, 'fieldset'); fields.className = 'cms-fields cms-block-fields';
        append(fields, 'legend', 'Atualizar números');
        append(fields, 'p', 'Os números são atualizados nas conferências do dia e você também pode corrigir aqui. Nas listas, uma linha por conteúdo: Título | detalhe | status (publicado, agendado ou aguardando).');
        form.addEventListener('input', () => { dirty = true; });
        const field = (label, name, value, attrs = {}) => {
          const wrap = append(fields, 'label', label);
          const input = append(wrap, 'input');
          input.name = name; input.value = value ?? '';
          Object.assign(input, attrs);
          return input;
        };
        const area = (label, name, value) => {
          const wrap = append(fields, 'label', label);
          const input = append(wrap, 'textarea');
          input.name = name; input.value = value; input.rows = 3;
          return input;
        };
        field('Seguidores', 'followers', ig.followers, { type: 'number', min: '0', required: true });
        field('Seguidores ontem à noite', 'followers_yesterday_night', ig.followers_yesterday_night, { type: 'number', min: '0', required: true });
        field('Meta de seguidores', 'goal', ig.goal, { type: 'number', min: '1', required: true });
        field('Sonho maior', 'dream_goal', ig.dream_goal, { type: 'number', min: '1', required: true });
        field('Publicados hoje', 'published_today', ig.published_today, { type: 'number', min: '0', required: true });
        field('Resumo de hoje', 'published_today_summary', ig.published_today_summary, { maxLength: 200 });
        field('Total no perfil', 'total_posts', ig.total_posts, { type: 'number', min: '0', required: true });
        field('Resumo dos agendados', 'scheduled_summary', ig.scheduled_summary, { maxLength: 200 });
        field('Melhor reel da semana', 'best_reel_title', ig.best_reel.title, { maxLength: 160 });
        field('Visualizações do melhor reel', 'best_reel_views', ig.best_reel.views, { type: 'number', min: '0', required: true });
        field('Ritmo do dia', 'rhythm_note', ig.rhythm_note, { maxLength: 300 });
        area('Hoje no perfil (um por linha)', 'published_today_items', itemsToText(ig.published_today_items));
        area('Próximos conteúdos (um por linha)', 'scheduled_items', itemsToText(ig.scheduled_items));
        const actions = append(fields, 'div'); actions.className = 'cms-actions';
        const save = button(actions, 'Salvar', () => {});
        save.type = 'submit'; save.className = 'cms-primary';
        save.disabled = missing;
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          if (missing) return;
          const value = (name) => form.elements[name].value;
          const payload = normalizeInstagram({
            followers: value('followers'),
            followers_yesterday_night: value('followers_yesterday_night'),
            goal: value('goal'),
            dream_goal: value('dream_goal'),
            published_today: value('published_today'),
            published_today_summary: value('published_today_summary'),
            published_today_items: textToItems(value('published_today_items')),
            total_posts: value('total_posts'),
            scheduled_summary: value('scheduled_summary'),
            scheduled_items: textToItems(value('scheduled_items')),
            best_reel: { title: value('best_reel_title'), views: value('best_reel_views') },
            rhythm_note: value('rhythm_note'),
            updated_at: new Date().toISOString(),
          });
          fields.disabled = busy = true;
          try {
            const { error } = await supabase.from('site_blocks')
              .upsert({ key: 'instagram', data: payload, updated_by: user.id }, { onConflict: 'key' });
            if (error) throw error;
            if (!active()) return;
            busy = dirty = false;
            instagram('Instagram salvo. Os números já estão valendo no painel.');
          } catch {
            if (active()) message.textContent = 'Não foi possível salvar. Confira os campos e tente de novo.';
          } finally {
            fields.disabled = busy = false;
          }
        });
      }

      await render();
      timer = window.setInterval(() => {
        // Relê os números com a aba aberta, sem apagar edição em andamento
        // e sem fazer a página pular de onde o Victor está lendo.
        if (active() && !dirty && !busy) {
          const y = window.scrollY;
          render().then(() => window.scrollTo(0, y)).catch(() => {});
        }
      }, 60000);
    }, { confirmDiscard: !notice });
  }

  function dashboard() {
    changeScreen(async (active) => {
      const { data, error } = await supabase.rpc('cms_dashboard');
      if (!active()) return;
      if (error) throw error;
      message.textContent = '';
      markNav('Visão geral');
      const head = append(screen, 'div'); head.className = 'cms-head';
      append(head, 'h2', 'Visão geral');
      button(head, '+ Nova notícia', () => openArticle()).className = 'cms-primary';
      const cards = append(screen, 'dl');
      cards.className = 'cms-stats';
      for (const [label, value, sub, subClass] of [
        ['Publicadas', data.published, data.today ? `▲ ${data.today} hoje` : 'nenhuma hoje', data.today ? 'is-up' : ''],
        ['Publicadas hoje', data.today, 'desde a meia-noite', ''],
        ['Agendadas', data.scheduled, data.scheduled ? 'aguardando horário' : 'nada programado', ''],
        ['Rascunhos', data.draft, 'ainda não publicadas', ''],
        ['Em revisão', data.review, 'aguardando aprovação', ''],
      ]) {
        const card = append(cards, 'div');
        append(card, 'dt', label);
        append(card, 'dd', String(value));
        const note = append(card, 'small', sub); note.className = `cms-stat-sub ${subClass}`;
      }
      if (admin) {
        const audienceData = await fetchAudience();
        if (!active()) return;
        const audCard = append(screen, 'section'); audCard.className = 'cms-panel-card';
        const audHead = append(audCard, 'div'); audHead.className = 'cms-head';
        append(audHead, 'h2', 'Audiência');
        button(audHead, 'Ver audiência', () => audience()).className = 'cms-primary';
        audienceCards(audCard, audienceData);
        if (!audienceData.connected) {
          append(audCard, 'p', 'Contador próprio ligando. Se os números não aparecerem em alguns minutos, avise para conferirmos.').className = 'cms-audience-note';
        }
      }
      await renderWeekChart(active);
      if (!active()) return;
      const quickCard = append(screen, 'section'); quickCard.className = 'cms-panel-card';
      append(quickCard, 'h2', 'Ações rápidas');
      const quick = append(quickCard, 'div'); quick.className = 'cms-quick';
      button(quick, 'Nova notícia', () => openArticle());
      button(quick, 'Buscar notícia', () => articles());
      button(quick, 'Ver agendadas', () => scheduled());
      button(quick, 'Anúncios do topo', () => siteBlock('top_ads'));
      button(quick, 'Ordenar Mais lidas', () => siteBlock('most_read'));
      const site = append(quick, 'a', 'Ver site'); site.href = 'https://www.oportaloficial.com.br'; site.target = '_blank'; site.rel = 'noopener noreferrer'; site.className = 'cms-link-button';
      const catCard = append(screen, 'section'); catCard.className = 'cms-panel-card';
      append(catCard, 'h2', 'Notícias por categoria');
      const categories = append(catCard, 'ul');
      categories.className = 'cms-list';
      for (const category of data.categories) {
        const row = append(categories, 'li');
        append(row, 'span', category.name);
        append(row, 'strong', String(category.total));
      }
      if (!data.categories.length) append(categories, 'li', 'Nenhuma categoria cadastrada.');
      const latestCard = append(screen, 'section'); latestCard.className = 'cms-panel-card';
      append(latestCard, 'h2', 'Últimas notícias');
      if (data.latest.length) ArticleList(data.latest, false, latestCard);
      else append(latestCard, 'p', 'Nenhuma notícia cadastrada.');
    });
  }

  function articles(nextPage = 0, notice = '', confirmDiscard = true) {
    changeScreen(async (active) => {
      const cats = await loadCategories().catch(() => []);
      let query = supabase.from('articles')
        .select('id, title, status, featured, visible_at, created_at, category_id', { count: 'exact' });
      if (filters.q) query = query.ilike('title', `%${filters.q}%`);
      if (filters.status) query = query.eq('status', filters.status);
      if (filters.category) query = query.eq('category_id', filters.category);
      const { data, count, error } = await query
        .order('created_at', { ascending: false }).order('id')
        .range(nextPage * pageSize, (nextPage + 1) * pageSize - 1);
      if (!active()) return;
      if (error) throw error;
      page = nextPage;
      message.textContent = notice;
      markNav('Notícias');
      const head = append(screen, 'div'); head.className = 'cms-head';
      append(head, 'h2', 'Notícias');
      button(head, '+ Nova notícia', () => openArticle()).className = 'cms-primary';
      const form = append(screen, 'form'); form.className = 'cms-filters';
      form.innerHTML = `
        <label>Buscar <input name="q" type="search" placeholder="Título da notícia"></label>
        <label>Status <select name="status">
          <option value="">Todos</option><option value="published">Publicada</option>
          <option value="scheduled">Agendada</option><option value="draft">Rascunho</option>
          <option value="in_review">Em revisão</option></select></label>
        <label>Categoria <select name="category"><option value="">Todas</option></select></label>
        <div class="cms-actions"><button type="submit">Filtrar</button><button type="button" data-clear>Limpar</button></div>`;
      form.elements.q.value = filters.q;
      form.elements.status.value = filters.status;
      for (const c of cats) { const o = append(form.elements.category, 'option', c.name); o.value = c.id; }
      form.elements.category.value = filters.category;
      form.addEventListener('submit', (e) => { e.preventDefault();
        filters.q = form.elements.q.value.trim(); filters.status = form.elements.status.value;
        filters.category = form.elements.category.value; articles(0, '', false); });
      form.querySelector('[data-clear]').addEventListener('click', () => {
        filters.q = filters.status = filters.category = ''; articles(0, '', false); });
      if (data.length) ArticleList(data, true);
      else append(screen, 'p', 'Nenhuma notícia encontrada.');
      const controls = append(screen, 'div');
      controls.className = 'cms-actions';
      if (page) button(controls, 'Anterior', () => articles(page - 1, '', false));
      if ((page + 1) * pageSize < count) button(controls, 'Próxima', () => articles(page + 1, '', false));
    }, { confirmDiscard });
  }

  function scheduled() {
    changeScreen(async (active) => {
      const { data, error } = await supabase.from('articles')
        .select('id, title, status, featured, visible_at, created_at')
        .eq('status', 'scheduled').gt('visible_at', new Date().toISOString())
        .order('visible_at', { ascending: true }).limit(50);
      if (!active()) return;
      if (error) throw error;
      message.textContent = '';
      markNav('Agendadas');
      const head = append(screen, 'div'); head.className = 'cms-head';
      append(head, 'h2', 'Agendadas');
      button(head, '+ Nova notícia', () => openArticle()).className = 'cms-primary';
      append(screen, 'p', 'Matérias programadas para entrar no site, na ordem de publicação.');
      if (data.length) ArticleList(data, true);
      else append(screen, 'p', 'Nenhuma matéria agendada no momento.');
    });
  }

  const blockTitles = { top_ads: 'Anúncios do topo', most_read: 'Mais lidas', videos: 'Vídeos', settings: 'Configurações' };

  async function loadBlock(key) {
    const { data, error } = await supabase.from('site_blocks').select('key, data').eq('key', key).maybeSingle();
    if (error) return { data: null, missing: true };
    return { data: data?.data ?? null, missing: false };
  }

  function siteBlock(key, notice = '') {
    changeScreen(async (active) => {
      const title = blockTitles[key];
      const { data, missing } = await loadBlock(key);
      let recent = [];
      if (key === 'most_read') {
        const { data: rows } = await supabase.from('articles')
          .select('slug, title, status, visible_at')
          .in('status', ['published', 'scheduled']).lte('visible_at', new Date().toISOString())
          .order('visible_at', { ascending: false }).limit(60);
        recent = rows || [];
      }
      let videoSeed = [];
      if (key === 'videos' && !normalizeVideos(data).length) {
        try { videoSeed = await (await fetch('/videos/todos.json')).json(); } catch { videoSeed = []; }
      }
      if (!active()) return;
      message.textContent = notice;
      markNav(title);
      append(screen, 'h2', title);
      if (missing) {
        append(screen, 'p', 'Esta tela ainda não está ligada ao banco: falta rodar o SQL da tabela site_blocks no Supabase (uma vez só). Os valores abaixo são os atuais do site; o botão Salvar fica desligado até o SQL ser aplicado.').className = 'cms-block-warning';
      }
      const form = append(screen, 'form'); form.className = 'cms-form';
      const fields = append(form, 'fieldset'); fields.className = 'cms-fields cms-block-fields';
      append(fields, 'legend', title);
      let dirty = false;
      form.addEventListener('input', () => { dirty = true; });
      cleanup = { dirty: () => dirty, destroy() {} };

      const field = (parent, label, name, value, attrs = {}) => {
        const wrap = append(parent, 'label', label);
        const input = append(wrap, 'input');
        input.name = name; input.value = value ?? '';
        Object.assign(input, attrs);
        return input;
      };
      const check = (parent, label, name, checked) => {
        const wrap = append(parent, 'label'); wrap.className = 'cms-check';
        const input = append(wrap, 'input'); input.type = 'checkbox'; input.name = name; input.checked = checked !== false;
        append(wrap, 'span', label);
        return input;
      };
      const rowTools = (row, rowsEl) => {
        const tools = append(row, 'div'); tools.className = 'cms-actions cms-row-tools';
        button(tools, '↑ Subir', () => { const prev = row.previousElementSibling; if (prev) rowsEl.insertBefore(row, prev); dirty = true; });
        button(tools, '↓ Descer', () => { const next = row.nextElementSibling; if (next) rowsEl.insertBefore(next, row); dirty = true; });
        button(tools, 'Remover', () => { row.remove(); dirty = true; });
      };

      let collect;
      if (key === 'top_ads') {
        append(fields, 'p', 'Artes do carrossel do topo, na ordem em que aparecem. Imagem: endereço do site (/anuncios/…) ou link https:// completo. Link do anúncio é opcional.');
        const rowsEl = append(fields, 'div'); rowsEl.className = 'cms-block-rows';
        const addRow = (ad = {}) => {
          const row = append(rowsEl, 'div'); row.className = 'cms-block-row';
          if (ad.image_url) { const img = append(row, 'img'); img.src = ad.image_url; img.alt = ad.alt || ad.label || ''; img.className = 'cms-ad-preview'; }
          field(row, 'Nome do anúncio', 'label', ad.label);
          field(row, 'Imagem (endereço)', 'image_url', ad.image_url, { required: true });
          field(row, 'Texto alternativo', 'alt', ad.alt);
          field(row, 'Link ao clicar (opcional)', 'link_url', ad.link_url, { placeholder: 'https://…' });
          check(row, 'Ativo no site', 'active', ad.active);
          rowTools(row, rowsEl);
        };
        (data ? normalizeTopAds(data) : structuredClone(defaultTopAds)).forEach(addRow);
        const addWrap = append(fields, 'div'); addWrap.className = 'cms-actions';
        button(addWrap, '+ Adicionar anúncio', () => { addRow({ active: true }); dirty = true; });
        collect = () => ({ items: [...rowsEl.querySelectorAll('.cms-block-row')].map((row) => ({
          label: row.querySelector('[name=label]').value.trim(),
          image_url: row.querySelector('[name=image_url]').value.trim(),
          alt: row.querySelector('[name=alt]').value.trim(),
          link_url: row.querySelector('[name=link_url]').value.trim(),
          active: row.querySelector('[name=active]').checked,
        })).filter((ad) => ad.image_url) });
      } else if (key === 'most_read') {
        append(fields, 'p', 'Você escolhe quem fica no topo do bloco “Mais lidas” e a ordem (quem paga mais, primeiro). Deixe vazio para voltar às matérias recentes, como é hoje.');
        const chosen = normalizeMostRead(data);
        for (let i = 0; i < 5; i++) {
          const wrap = append(fields, 'label', `${i + 1}º lugar`);
          const select = append(wrap, 'select'); select.name = `slug_${i}`;
          const empty = append(select, 'option', '— vazio —'); empty.value = '';
          for (const article of recent) {
            const option = append(select, 'option', article.title); option.value = article.slug;
          }
          if (chosen[i] && !recent.some((a) => a.slug === chosen[i])) {
            const option = append(select, 'option', chosen[i]); option.value = chosen[i];
          }
          select.value = chosen[i] || '';
        }
        collect = () => ({ slugs: [0, 1, 2, 3, 4].map((i) => form.elements[`slug_${i}`].value).filter(Boolean) });
      } else if (key === 'videos') {
        append(fields, 'p', 'Vídeos da capa, na ordem em que aparecem (o primeiro é o de maior destaque). Capa: endereço da imagem; se deixar vazio, usa a capa padrão do reel.');
        const rowsEl = append(fields, 'div'); rowsEl.className = 'cms-block-rows';
        const addRow = (video = {}) => {
          const row = append(rowsEl, 'div'); row.className = 'cms-block-row';
          field(row, 'Título', 'title', video.title, { required: true });
          field(row, 'Link do vídeo (Instagram)', 'url', video.url, { required: true, placeholder: 'https://www.instagram.com/reel/…' });
          field(row, 'Capa (endereço da imagem)', 'cover_url', video.cover_url || (video.id ? `/videos/todos/${video.id}.jpg` : ''));
          field(row, 'Visualizações', 'views', video.views ?? 0, { type: 'number', min: '0' });
          const idInput = field(row, 'ID do reel (opcional)', 'id', video.id || '');
          idInput.hidden = true;
          check(row, 'Ativo no site', 'active', video.active);
          rowTools(row, rowsEl);
        };
        const current = normalizeVideos(data);
        (current.length ? current : videoSeed.map((v) => ({ ...v, active: true }))).forEach(addRow);
        const addWrap = append(fields, 'div'); addWrap.className = 'cms-actions';
        button(addWrap, '+ Adicionar vídeo', () => { addRow({ active: true }); dirty = true; });
        collect = () => ({ items: [...rowsEl.querySelectorAll('.cms-block-row')].map((row) => ({
          id: row.querySelector('[name=id]').value.trim(),
          title: row.querySelector('[name=title]').value.trim(),
          url: row.querySelector('[name=url]').value.trim(),
          cover_url: row.querySelector('[name=cover_url]').value.trim(),
          views: Number(row.querySelector('[name=views]').value) || 0,
          active: row.querySelector('[name=active]').checked,
        })).filter((video) => video.url && video.title) });
      } else {
        const settings = data ? normalizeSettings(data) : { ...defaultSettings };
        append(fields, 'p', 'Dados gerais do site. Instagram e YouTube atualizam os links do topo e do rodapé; o rótulo é o texto vermelho do letreiro de notícias.');
        field(fields, 'Nome do site', 'site_name', settings.site_name, { required: true, maxLength: 80 });
        field(fields, 'Instagram (link)', 'instagram_url', settings.instagram_url, { required: true });
        field(fields, 'YouTube (link)', 'youtube_url', settings.youtube_url, { required: true });
        field(fields, 'E-mail de contato', 'contact_email', settings.contact_email, { type: 'email', required: true });
        field(fields, 'Rótulo do letreiro', 'ticker_label', settings.ticker_label, { required: true, maxLength: 24 });
        collect = () => ({
          site_name: form.elements.site_name.value.trim(),
          instagram_url: form.elements.instagram_url.value.trim(),
          youtube_url: form.elements.youtube_url.value.trim(),
          contact_email: form.elements.contact_email.value.trim(),
          ticker_label: form.elements.ticker_label.value.trim(),
        });
      }

      const actions = append(fields, 'div'); actions.className = 'cms-actions';
      const save = button(actions, 'Salvar', () => {});
      save.type = 'submit'; save.className = 'cms-primary';
      save.disabled = missing;
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (missing) return;
        fields.disabled = busy = true;
        try {
          const { error } = await supabase.from('site_blocks')
            .upsert({ key, data: collect(), updated_by: user.id }, { onConflict: 'key' });
          if (error) throw error;
          if (!active()) return;
          busy = dirty = false;
          siteBlock(key, `${title} salvo. Já está valendo no site.`);
        } catch {
          if (active()) message.textContent = 'Não foi possível salvar. Confira os campos e tente de novo.';
        } finally {
          fields.disabled = busy = false;
        }
      });
    }, { confirmDiscard: !notice });
  }

  function openArticle(id) {
    changeScreen(async (active) => {
      const { mountArticleForm } = await import('./article-form.js');
      const mounted = await mountArticleForm(screen, {
        id, user, profile, active, loadCategories,
        setBusy: (value) => { busy = value; },
        notify: (text) => { if (active()) message.textContent = text; },
        back: (notice) => articles(page, notice, !notice),
      });
      if (active()) cleanup = mounted;
      else mounted?.destroy();
    });
  }

  function categories(notice = '') {
    changeScreen(async (active) => {
      const items = await loadCategories();
      if (!active()) return;
      message.textContent = notice;
      markNav('Categorias');
      append(screen, 'h2', 'Categorias');
      const form = append(screen, 'form');
      form.className = 'cms-form';
      form.innerHTML = `
        <fieldset class="cms-fields">
          <legend>Nova categoria</legend>
          <label>Nome <input name="name" required maxlength="120"></label>
          <label>Slug <input name="slug" required maxlength="120" pattern="[a-z0-9]+(-[a-z0-9]+)*"></label>
          <label>Ordem no menu <input name="menu_order" type="number" value="0" min="0" max="2147483647" required></label>
          <label class="cms-check"><input name="active" type="checkbox" checked> Ativa</label>
          <label class="cms-check"><input name="show_in_menu" type="checkbox" checked> Mostrar no menu</label>
          <div class="cms-actions"><button type="submit">Salvar categoria</button><button type="button" data-new>Nova categoria</button></div>
        </fieldset>
      `;
      const fields = form.querySelector('fieldset');
      let selected;
      let dirty = false;
      form.addEventListener('input', () => { dirty = true; });
      cleanup = { dirty: () => dirty, destroy() {} };
      const loadForm = (item) => {
        if (dirty && !window.confirm('Descartar alterações sem salvar?')) return;
        selected = item?.id;
        form.reset();
        fields.querySelector('legend').textContent = item ? 'Editar categoria' : 'Nova categoria';
        if (item) {
          for (const key of ['name', 'slug', 'menu_order']) form.elements[key].value = item[key];
          for (const key of ['active', 'show_in_menu']) form.elements[key].checked = item[key];
        }
        dirty = false;
        form.elements.name.focus();
      };
      form.querySelector('[data-new]').addEventListener('click', () => loadForm());
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const values = new FormData(form);
        const data = {
          name: values.get('name').trim(), slug: values.get('slug'),
          menu_order: Number(values.get('menu_order')),
          active: values.has('active'), show_in_menu: values.has('show_in_menu'),
        };
        fields.disabled = busy = true;
        try {
          const query = supabase.from('categories');
          const { data: saved, error } = await (selected ? query.update(data).eq('id', selected) : query.insert(data))
            .select('id').single();
          if (error || !saved) throw error;
          if (!active()) return;
          busy = dirty = false;
          categories('Categoria salva.');
        } catch {
          if (active()) message.textContent = 'Não foi possível salvar. Confira os dados e se o slug já existe.';
        } finally {
          fields.disabled = busy = false;
        }
      });
      const list = append(screen, 'ul');
      list.className = 'cms-list';
      for (const item of items) {
        const row = append(list, 'li');
        const info = append(row, 'div');
        append(info, 'strong', item.name);
        append(info, 'small', `${item.slug} · ${item.active ? 'Ativa' : 'Inativa'}`);
        button(row, 'Editar', () => loadForm(item));
      }
    });
  }

  function staff(notice = '') {
    changeScreen(async (active) => {
      const { mountStaff } = await import('./staff.js');
      const mounted = await mountStaff(screen, {
        user, active,
        notify: (text) => { if (active()) message.textContent = text; },
        setBusy: (value) => { busy = value; },
        reload: staff,
      });
      if (active()) {
        cleanup = mounted;
        markNav('Equipe');
        if (notice) message.textContent = notice;
      }
    }, { confirmDiscard: !notice });
  }

  button(navigation, 'Visão geral', dashboard);
  button(navigation, 'Notícias', () => articles());
  button(navigation, 'Nova notícia', () => openArticle());
  button(navigation, 'Agendadas', () => scheduled());
  if (admin) {
    button(navigation, 'Audiência', () => audience());
    button(navigation, 'Instagram', () => instagram());
    button(navigation, 'Anúncios do topo', () => siteBlock('top_ads'));
    button(navigation, 'Mais lidas', () => siteBlock('most_read'));
    button(navigation, 'Vídeos', () => siteBlock('videos'));
    button(navigation, 'Categorias', () => categories());
    button(navigation, 'Equipe', () => staff());
    button(navigation, 'Configurações', () => siteBlock('settings'));
  }
  dashboard();

  return {
    destroy() {
      revision++;
      cleanup?.destroy();
      root.replaceChildren();
    },
  };
}
