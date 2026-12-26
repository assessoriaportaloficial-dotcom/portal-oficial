import './style.css';
import { mountPublicNews } from './public/routes.js';
import { initAdCarousels } from './site-blocks.js';
import { supabase } from './supabase.js';

const youtubeUrl = 'https://www.youtube.com/@portaloficial-n1j';
const instagramUrl = 'https://www.instagram.com/portal__oficial?avpt=OTJidXdxNDh2b2R0';
const whatsappUrl = 'https://wa.me/5561993273737';
const youtubeMark = '<span class="youtube-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 5v14l11-7z"/></svg></span>';
const instagramMark = '<span class="instagram-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></span>';
const whatsappMark = '<span class="whatsapp-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.2Z"/></svg></span>';
const wordmark = '<span class="brand-wordmark"><span>PORTAL</span><b>OFICIAL</b></span>';

document.querySelector('#app').innerHTML = `
  <header class="site-header">
    <div class="header-inner">
      <div class="utility-bar">
        <button class="menu-button" id="menuButton" aria-label="Abrir menu" aria-controls="mobilePanel" aria-expanded="false">
          <span></span><span></span><span></span>
          <b>Menu</b>
        </button>
        <button class="notification-button" id="notificationButton" type="button" aria-pressed="false" aria-label="Ativar notificações">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21h-3.4" /></svg>
          <span>Ative nossas notificações</span>
        </button>
      </div>

      <a class="brand" href="/" aria-label="Portal Oficial">
        ${wordmark}
      </a>

      <div class="header-actions">
        <a class="video-link" href="${youtubeUrl}" target="_blank" rel="noopener noreferrer" aria-label="Assistir ao canal do Portal Oficial no YouTube">
          <span>Portal Oficial</span>
          ${youtubeMark}
        </a>
        <a class="instagram-link" href="${instagramUrl}" target="_blank" rel="noopener noreferrer" aria-label="Instagram do Portal Oficial">
          <span>Instagram</span>
          ${instagramMark}
        </a>
        <button class="search-button" id="searchButton" aria-label="Buscar" aria-controls="searchPanel" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <b>Busca</b>
        </button>
      </div>

      <nav class="category-nav" id="categoryNav" aria-label="Categorias">
      </nav>
    </div>
  </header>
  <div class="news-ticker" aria-label="Últimas notícias">
    <span class="ticker-label">ÚLTIMAS</span>
    <div class="ticker-viewport"><div class="ticker-track" id="newsTickerTrack"></div></div>
  </div>

  <main>
    <p class="empty-state public-status" id="publicStatus" role="status" hidden></p>
    <div class="home-page" id="homePage" hidden>
      <div class="ad-slot ad-carousel" id="homeAdCarousel" aria-label="Espaço publicitário" aria-roledescription="carrossel">
        <img class="ad-slide is-active" src="/anuncios/novo-gama-cidade-segura.jpg" alt="Prefeitura de Novo Gama: sétima cidade mais segura do Estado de Goiás" aria-hidden="true" />
        <img class="ad-slide" src="/anuncios/camara-novo-gama-v2.jpg" alt="Câmara Municipal de Novo Gama: transparência e compromisso para representar você" aria-hidden="true" />
        <img class="ad-slide" src="/anuncios/sua-marca-aqui.jpg" alt="Sua marca aqui: anuncie no Portal Oficial" aria-hidden="true" />
      </div>
      <section class="featured-section" id="featuredSection" hidden></section>

      <section class="latest-section" id="ultimas">
        <div class="section-heading">
          <h2>Últimas notícias</h2>
          <a href="/ultimas-noticias">Ver tudo</a>
        </div>
        <div class="news-grid" id="newsGrid"></div>
        <p class="empty-state" id="emptyState" hidden>Nenhuma notícia encontrada para esta busca.</p>
      </section>
      <section class="most-read" id="mostRead" aria-label="Mais lidas"></section>
      <section class="videos-section" aria-label="Vídeos do Portal">
        <div class="videos-heading"><h2>Vídeos do Portal</h2><a href="https://www.instagram.com/portal__oficial/" target="_blank" rel="noopener noreferrer">Ver no Instagram</a></div>
        <div class="videos-scroll"><div class="videos-grid" id="videosGrid"></div><span class="videos-arrow" aria-hidden="true">›</span></div>
      </section>
      <section class="holiday-section" id="holidaySection" aria-label="Próximo feriado nacional"></section>
    </div>

    <section class="category-page" id="categoryPage" hidden>
      <div class="ad-slot ad-carousel" aria-label="Espaço publicitário" aria-roledescription="carrossel">
        <img class="ad-slide is-active" src="/anuncios/novo-gama-cidade-segura.jpg" alt="Prefeitura de Novo Gama: sétima cidade mais segura do Estado de Goiás" aria-hidden="true" />
        <img class="ad-slide" src="/anuncios/camara-novo-gama-v2.jpg" alt="Câmara Municipal de Novo Gama: transparência e compromisso para representar você" aria-hidden="true" />
        <img class="ad-slide" src="/anuncios/sua-marca-aqui.jpg" alt="Sua marca aqui: anuncie no Portal Oficial" aria-hidden="true" />
      </div>
      <nav class="breadcrumbs" aria-label="Trilha de navegação">
        <a href="/">Página inicial</a><span>›</span><span id="categoryBreadcrumb"></span>
      </nav>
      <div class="category-layout">
        <div class="category-stories">
          <h1 class="category-banner" id="categoryTitle"></h1>
          <article class="category-feature" id="categoryFeature"></article>
          <div class="category-news-grid" id="categoryNewsGrid"></div>
          <p class="empty-state category-empty" id="categoryEmpty" hidden>Ainda não há notícias publicadas nesta editoria.</p>
          <nav class="news-pagination" id="newsPagination" aria-label="Páginas de notícias" hidden></nav>
        </div>
        <aside class="category-ads" aria-label="Espaços publicitários">
          <div class="ad-rectangle"></div>
          <div class="ad-rectangle"></div>
        </aside>
      </div>
    </section>
    <div id="articlePage" hidden></div>
    <section id="staticPage" class="static-page" hidden></section>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <div class="footer-top">
        <a class="footer-brand" href="/" aria-label="Portal Oficial">${wordmark}</a>
        <p>Todos os direitos reservados — Portal Oficial</p>
      </div>
      <div class="footer-bottom">
        <nav aria-label="Institucional">
          <a href="/">Início</a>
          <a href="/ultimas-noticias">Últimas notícias</a>
          <a href="/sobre">Sobre</a>
          <a href="/contato">Contato</a>
          <a href="/privacidade">Privacidade</a>
          <a href="/contato">Anuncie aqui</a>
        </nav>
        <div class="footer-socials">
          <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp do Portal Oficial: (61) 99327-3737">${whatsappMark}</a>
          <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer" aria-label="Instagram do Portal Oficial">${instagramMark}</a>
          <a href="${youtubeUrl}" target="_blank" rel="noopener noreferrer" aria-label="YouTube do Portal Oficial">${youtubeMark}</a>
        </div>
      </div>
      <p class="footer-tagline">WhatsApp: <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer">(61) 99327-3737</a> — envie sua denúncia, pauta ou anuncie com a gente.</p>
      <p class="footer-tagline">Política • Cidade • Segurança • Eventos — notícias do Distrito Federal, de Goiás e de todo o Brasil.</p>
    </div>
  </footer>

  <div class="mobile-panel" id="mobilePanel" role="dialog" aria-modal="true" aria-label="Menu" aria-hidden="true" inert>
    <div class="panel-head">
      ${wordmark}
      <button id="closeMenu" aria-label="Fechar menu">×</button>
    </div>
    <div class="panel-socials">
      <a href="${youtubeUrl}" target="_blank" rel="noopener noreferrer">${youtubeMark} YouTube</a>
      <a href="${instagramUrl}" target="_blank" rel="noopener noreferrer">${instagramMark} Instagram</a>
    </div>
    <nav aria-label="Editorias">
    </nav>
  </div>
  <div class="overlay" id="overlay"></div>
  <section class="search-panel" id="searchPanel" role="dialog" aria-modal="true" aria-label="Buscar notícias" aria-hidden="true" inert>
    <div class="search-brand">${wordmark}</div>
    <form id="searchForm" role="search">
      <label for="searchInput">Buscar notícias</label>
      <div class="search-field">
        <input id="searchInput" type="search" maxlength="120" placeholder="Digite um assunto ou palavra-chave" />
        <button type="submit">Buscar</button>
      </div>
    </form>
    <button class="search-close" id="closeSearch" aria-label="Fechar busca">×</button>
  </section>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`;

const menuButton = document.querySelector('#menuButton');
const mobilePanel = document.querySelector('#mobilePanel');
const overlay = document.querySelector('#overlay');
const closeMenu = document.querySelector('#closeMenu');
const searchButton = document.querySelector('#searchButton');
const searchPanel = document.querySelector('#searchPanel');
const searchInput = document.querySelector('#searchInput');
const notificationButton = document.querySelector('#notificationButton');
const toast = document.querySelector('#toast');
let notificationsEnabled = false;
let toastTimeout;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 4000);
}

function updateNotificationButton() {
  notificationButton.setAttribute('aria-pressed', String(notificationsEnabled));
  notificationButton.setAttribute('aria-label', notificationsEnabled ? 'Desativar notificações' : 'Ativar notificações');
  notificationButton.querySelector('span').textContent = notificationsEnabled
    ? 'Notificações ativadas'
    : 'Ative nossas notificações';
}

async function toggleNotifications() {
  if (!('Notification' in window)) {
    showToast('Este navegador não oferece suporte a notificações.');
    return;
  }

  if (notificationsEnabled) {
    notificationsEnabled = false;
    updateNotificationButton();
    showToast('Notificações desativadas neste site.');
    return;
  }

  if (Notification.permission === 'denied') {
    showToast('Notificações bloqueadas. Altere a permissão nas configurações do navegador.');
    return;
  }

  notificationButton.disabled = true;
  try {
    const permission = Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

    if (permission !== 'granted') {
      showToast('A permissão para notificações não foi concedida.');
      return;
    }

    notificationsEnabled = true;
    updateNotificationButton();
    showToast('Permissão para notificações ativada neste navegador.');
    new Notification('Portal Oficial', { body: 'Notificações ativadas neste navegador.' });
  } catch (error) {
    showToast('Não foi possível ativar as notificações. Tente novamente.');
    console.error('Falha ao solicitar permissão para notificações:', error);
  } finally {
    notificationButton.disabled = false;
  }
}

const panels = [
  { element: mobilePanel, trigger: menuButton, initialFocus: closeMenu },
  { element: searchPanel, trigger: searchButton, initialFocus: searchInput },
];
const pageContent = document.querySelectorAll('.site-header, .mobile-channel, main');
let activePanel = null;

function showPanel(nextPanel = null) {
  const previousPanel = activePanel;
  if (previousPanel === nextPanel) return;

  activePanel = nextPanel;
  pageContent.forEach((element) => { element.inert = Boolean(nextPanel); });
  overlay.classList.toggle('open', Boolean(nextPanel));
  document.body.classList.toggle('panel-open', Boolean(nextPanel));

  if (nextPanel) {
    nextPanel.element.inert = false;
    nextPanel.element.removeAttribute('aria-hidden');
    nextPanel.element.classList.add('open');
    nextPanel.trigger.setAttribute('aria-expanded', 'true');
    nextPanel.initialFocus.focus({ preventScroll: true });
  } else {
    previousPanel.trigger.focus({ preventScroll: true });
  }

  if (previousPanel) {
    previousPanel.element.inert = true;
    previousPanel.element.setAttribute('aria-hidden', 'true');
    previousPanel.element.classList.remove('open');
    previousPanel.trigger.setAttribute('aria-expanded', 'false');
  }
}

function closePanels() {
  showPanel();
}

panels.forEach((panel) => panel.trigger.addEventListener('click', () => showPanel(panel)));
notificationButton.addEventListener('click', toggleNotifications);
closeMenu.addEventListener('click', closePanels);
overlay.addEventListener('click', closePanels);
document.querySelector('#closeSearch').addEventListener('click', closePanels);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePanels();
});

initAdCarousels();

mountPublicNews(closePanels);

// Contador próprio de audiência (2026-12-26): registra a página aberta com um
// identificador aleatório guardado no navegador do visitante (sem nome, e-mail
// ou IP). O painel lê só os totais. Falha em silêncio: nunca quebra o site.
function portalVisitorId() {
  try {
    let id = window.localStorage.getItem('portal-visitor-id');
    if (!id) {
      id = window.crypto.randomUUID();
      window.localStorage.setItem('portal-visitor-id', id);
    }
    return id;
  } catch {
    return null;
  }
}

let lastTrackedPath = '';
let lastTrackedAt = 0;

function trackPageView() {
  if (!supabase || navigator.webdriver || navigator.doNotTrack === '1') return;
  const path = window.location.pathname;
  const now = Date.now();
  if (path === lastTrackedPath && now - lastTrackedAt < 3000) return;
  lastTrackedPath = path;
  lastTrackedAt = now;
  const visitorId = portalVisitorId();
  if (!visitorId) return;
  supabase.from('page_views').insert({ visitor_id: visitorId, path })
    .then(() => {}, () => {});
}

const originalPushState = window.history.pushState.bind(window.history);
window.history.pushState = (...args) => {
  originalPushState(...args);
  trackPageView();
};
window.addEventListener('popstate', trackPageView);
trackPageView();
