import { supabase } from '../supabase.js';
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

// Audiência (Google Analytics GA4 G-PY1ZC3FW6V, instalado no site em 2026-12-22).
// Ponto único de busca: quando a leitura via API do Google for autorizada,
// esta função passa a devolver os números reais neste mesmo formato e os
// cards do painel se preenchem sozinhos. Até lá, connected=false e valores
// nulos — nenhum número é inventado.
async function fetchAudience() {
  return {
    connected: false,
    activeNow: null,
    visitorsToday: null,
    visitorsTotal: null,
    topArticle: null,
  };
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
    const pending = 'aguardando autorização do Google';
    for (const [label, value, sub, isText] of [
      ['Visitantes agora', audience.activeNow, audience.connected ? 'no site neste momento' : pending, false],
      ['Visitantes hoje', audience.visitorsToday, audience.connected ? 'desde a meia-noite' : pending, false],
      ['Total de visitantes', audience.visitorsTotal, audience.connected ? 'desde a instalação do contador' : pending, false],
      ['Matéria mais lida', audience.topArticle, audience.connected ? 'mais acessada do portal' : pending, true],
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
      append(card, 'h2', 'Contador de visitas instalado');
      append(card, 'p', 'O contador do Google Analytics já está instalado no site e contando as visitas desde 22/12/2026. Para os números aparecerem aqui dentro do painel, falta autorizar a leitura dos dados na conta do Google — é um passo único.');
      append(card, 'p', 'Enquanto isso, os números reais já aparecem no Google Analytics: em “Tempo real”, quem está no site agora; em “Relatórios”, quantos acessaram hoje e no total, e quais matérias foram mais lidas.');
      const actions = append(card, 'div'); actions.className = 'cms-actions';
      analyticsButton(actions, 'Ver números no Analytics');
    });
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
          append(audCard, 'p', 'Contador instalado e contando no site. Falta autorizar a leitura no Google para os números aparecerem aqui — por enquanto, veja no Analytics.').className = 'cms-audience-note';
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
      button(quick, 'Anúncios do topo', () => placeholder('Anúncios do topo'));
      button(quick, 'Ordenar Mais lidas', () => placeholder('Mais lidas'));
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

  function placeholder(name) {
    changeScreen(async () => {
      message.textContent = '';
      markNav(name);
      append(screen, 'h2', name);
      if (name === 'Anúncios do topo') {
        append(screen, 'p', 'Artes atuais no topo do site, nesta ordem:');
        const list = append(screen, 'ul'); list.className = 'cms-list';
        for (const [label, src] of [
          ['Prefeitura de Novo Gama — cidade segura', '/anuncios/novo-gama-cidade-segura.jpg'],
          ['Câmara Municipal de Novo Gama', '/anuncios/camara-novo-gama-v2.jpg'],
          ['SUA MARCA AQUI', '/anuncios/sua-marca-aqui.jpg'],
        ]) {
          const row = append(list, 'li');
          const info = append(row, 'div'); append(info, 'strong', label);
          const img = append(info, 'img'); img.src = src; img.alt = label; img.className = 'cms-ad-preview';
        }
        append(screen, 'p', 'Para trocar as artes direto por aqui, falta ligar esta tela ao banco de dados (próxima etapa). Por enquanto, peça a troca no chat que ela é publicada no código.');
      } else if (name === 'Mais lidas') {
        append(screen, 'p', 'Hoje o bloco “Mais lidas” da capa segue as matérias recentes. Para você ordenar quem fica no topo direto por aqui, falta ligar esta tela ao banco de dados (próxima etapa).');
      } else if (name === 'Vídeos') {
        append(screen, 'p', 'Os vídeos da capa vêm dos reels do Instagram @portal__oficial. Para atualizar a lista direto por aqui, falta ligar esta tela ao banco de dados (próxima etapa).');
      } else {
        append(screen, 'p', 'Configurações do site (nome, redes sociais, contato) entram aqui na próxima etapa, ligadas ao banco de dados.');
      }
    });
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
    button(navigation, 'Anúncios do topo', () => placeholder('Anúncios do topo'));
    button(navigation, 'Mais lidas', () => placeholder('Mais lidas'));
    button(navigation, 'Vídeos', () => placeholder('Vídeos'));
    button(navigation, 'Categorias', () => categories());
    button(navigation, 'Equipe', () => staff());
    button(navigation, 'Configurações', () => placeholder('Configurações'));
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
