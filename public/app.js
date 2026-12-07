import { db, auth, cloud, requestPersistence } from './db.js';
import {
  esc, hash, hue, toneFor, linkifyText, SECTION, isSection, sectionName, countItems,
  madeCount, avgStars, PORTIONS, scaleText, scaleStep, stepNote, portionLabel, PASSWORD_MIN, authError, validEmail, installContext, buildShelf, FAV_BOOK, LOOSE_BOOK, NAME_MAX, cleanName, nameSize, filterRecipes, HEADER_COLORS,
} from './lib.js';

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');

const state = {
  recipes: [],
  filter: null,       // label selecionada ('__fav' = favoritas)
  query: '',          // busca
  checks: new Map(),  // marcações temporárias (ingredientes/passos) por receita
  scale: new Map(),   // porção escolhida por receita (0.5 = metade)
  diaryOpen: new Set(), // receitas com a aba Diary aberta
  writing: null,      // id da receita com o formulário do diary aberto
};

/* ---------- ícones (traço fino, como na referência) ---------- */
const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  chevron: svg('<path d="M9 18l6-6-6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>'),
  heartFill: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" fill="currentColor"/>'),
  basket: svg('<path d="M4 10h16l-1.5 9a1 1 0 01-1 .8h-11a1 1 0 01-1-.8z"/><path d="M8 10l3-6M16 10l-3-6M9 14v3M15 14v3"/>'),
  steps: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>'),
  tag: svg('<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor"/>', 'stroke-width="1.5"'),
  link: svg('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'),
  external: svg('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>'),
  asterisk: svg('<path d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"/>', 'stroke-width="2.6"'),
  book: svg('<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11M9 8h6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  share: svg('<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8"/><path d="M5 12v6.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V12"/>'),
  image: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-9 8.5"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V5A1.5 1.5 0 0014 3.5H5A1.5 1.5 0 003.5 5v9A1.5 1.5 0 005 15.5h3.5"/>'),
  file: svg('<path d="M14 3.5H7a1.5 1.5 0 00-1.5 1.5v14A1.5 1.5 0 007 20.5h10a1.5 1.5 0 001.5-1.5V8z"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h4"/>'),
  list: svg('<rect x="4" y="5" width="5" height="5" rx="1.2"/><rect x="4" y="14" width="5" height="5" rx="1.2"/><path d="M12.5 7.5H20M12.5 16.5H20"/>'),
};

const DOT = '<i class="dot"></i>';
// Nome da saudação ("Hi, …"): perguntado na primeira vez que o app abre.
const NAME_KEY = 'buttercup-name';
const localName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };

// Cor do topo da tela inicial (escolhida no rodapé, guardada só neste aparelho).
const COLOR_KEY = 'buttercup-header-color';
const getHeaderColor = () => { try { return HEADER_COLORS[localStorage.getItem(COLOR_KEY)] ? localStorage.getItem(COLOR_KEY) : 'azul'; } catch { return 'azul'; } };
const setHeaderColor = (k) => { try { localStorage.setItem(COLOR_KEY, k); } catch { /* ok */ } };
const headerVars = (k) => HEADER_COLORS[k].c.map((v, i) => `--h${i + 1}:${v}`).join(';');
// Jeito de ver as receitas na tela inicial: 'list' ou 'grid' (galeria), guardado neste aparelho.
const VIEW_KEY = 'buttercup-view';
const getView = () => { try { return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'; } catch { return 'list'; } };
const setView = (v) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* ok */ } };
const viewBtn = () => getView() === 'grid'
  ? `<button class="glass-btn" id="view-toggle" aria-label="Ver em lista">${ICON.list}</button>`
  : `<button class="glass-btn" id="view-toggle" aria-label="Ver em galeria">${ICON.grid}</button>`;

try { localStorage.removeItem('buttercup-header-bg'); } catch { /* foto antiga de fundo: não é mais usada */ }

const FOOD = ['🍲', '🥗', '🍰', '🍝', '🥘', '🍳', '🥞', '🍪'];

/* ---------- utilitários ---------- */
const uid = () => (crypto.randomUUID
  ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

const foodEmoji = (text) => FOOD[hash(text) % FOOD.length];

// Cor de cada label: escolhida pela usuária (guardada neste aparelho) ou automática pelo nome.
const LABEL_COLORS_KEY = 'buttercup-label-colors';
const TONES = ['Verde', 'Pêssego', 'Menta', 'Rosa', 'Azul', 'Lavanda', 'Amarelo', 'Cinza'];
const labelColors = () => { try { return JSON.parse(localStorage.getItem(LABEL_COLORS_KEY)) || {}; } catch { return {}; } };
const setLabelColor = (label, tone) => {
  const m = labelColors();
  m[label.toLowerCase()] = tone;
  try { localStorage.setItem(LABEL_COLORS_KEY, JSON.stringify(m)); } catch { /* ok */ }
};
const labelTone = (label) => toneFor(label, labelColors());
const linkify = (text) => linkifyText(text, ICON.external);
const tagHTML = (label) => `<span class="tag tone-${labelTone(label)}">${esc(label)}</span>`;
const plural = (n, one, many) => `<strong>${n}</strong>${n === 1 ? one : many}`;

const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const starsHTML = (n) =>
  `<span class="stars" aria-label="${n} de 5 estrelas">${[1, 2, 3, 4, 5].map((i) => `<span class="${i <= n ? 'on' : ''}">${ICON.star}</span>`).join('')}</span>`;

function allLabels() {
  const map = new Map();
  for (const r of state.recipes) for (const l of r.labels) map.set(l.toLowerCase(), l);
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function go(path, replace = false) {
  if (replace) location.replace('#' + path);
  else location.hash = path;
}

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('is-on'), 2200);
}

/* ---------- imagens: reduz a foto antes de salvar ---------- */
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagem inválida')); };
    img.src = url;
  });
}

function resize(img, max, quality) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', quality);
}

async function processPhoto(file) {
  const img = await loadImage(file);
  return { photo: resize(img, 1400, 0.82), thumb: resize(img, 280, 0.8) };
}

/* ---------- roteamento (hash, sem recarregar = continua em tela cheia) ---------- */
function route() {
  const [, a, b] = (location.hash.slice(1) || '/').split('/');
  if (a === 'r' && b) renderDetail(b);
  else if (a === 'livro' && b) renderBook(decodeURIComponent(b));
  else if (a === 'nova') renderForm(null);
  else if (a === 'editar' && b) renderForm(b);
  else renderHome();
  document.body.dataset.page = a === 'r' ? 'detail' : a || 'home';
  window.scrollTo(0, 0);
}

/* ================================================================
   TELA INICIAL
   ================================================================ */
/* ---------- livros (experimento): cada label vira um livro na tela inicial ---------- */
// livros criados à mão (mesmo vazios), guardados neste aparelho e na conta: { list: ['Natal', …] }
const BOOKS_KEY = 'buttercup-books';
const getBooks = () => { try { return { list: JSON.parse(localStorage.getItem(BOOKS_KEY))?.list || [] }; } catch { return { list: [] }; } };
function saveBooks(b) {
  try { localStorage.setItem(BOOKS_KEY, JSON.stringify(b)); } catch { /* ok */ }
  auth.setMeta({ books: b }).catch((err) => console.error(err)); // sem internet: fica no aparelho
}
const BOOK_NAME_MAX = 22;
// cor do livro = cor da label (a mesma que aparece nas etiquetas das receitas)
const bookTone = (b) => (b.key === FAV_BOOK ? 3 : b.key === LOOSE_BOOK ? 7 : labelTone(b.name));
// livros sem cor escolhida ganham uma cor ainda não usada na estante (e fica guardada; as etiquetas acompanham)
function varyBookTones(shelf) {
  const chosen = labelColors();
  const used = new Map();
  const real = (b) => b.key !== FAV_BOOK && b.key !== LOOSE_BOOK;
  for (const b of shelf) if (!real(b) || chosen[b.key] != null) used.set(bookTone(b), (used.get(bookTone(b)) || 0) + 1);
  for (const b of shelf) {
    if (!real(b) || chosen[b.key] != null) continue;
    const start = hue(b.name);
    const order = [0, 1, 2, 3, 4, 5, 6].map((d) => (start + d) % 7);
    const t = order.reduce((best, x) => ((used.get(x) || 0) < (used.get(best) || 0) ? x : best), order[0]);
    setLabelColor(b.name, t);
    used.set(t, (used.get(t) || 0) + 1);
  }
}
// palavra comprida ("Sobremesas") ganha letra menor em vez de quebrar no meio
const titleSize = (name) => { const w = Math.max(...name.split(/\s+/).map((x) => x.length)); return w > 12 ? 'is-xs' : w > 8 ? 'is-sm' : ''; };
const bookHref = (b) => `#/livro/${encodeURIComponent(b.key)}`;
const countText = (n) => (n ? `${n} ${n === 1 ? 'receita' : 'receitas'}` : 'Em branco');

// livro 3D da vitrine: capa, lombada, folhas e contracapa de verdade (CSS 3D)
const bookThick = (b) => 22 + Math.min(b.recipes.length, 16) * 1.6;
const thumbsHTML = (b, n = 3) => {
  const t = b.recipes.slice(0, n);
  return t.length ? t.map((r) => `<span class="b3__thumb thumb tone-${hue(r.name)}">${r.thumb ? `<img src="${r.thumb}" alt="" loading="lazy">` : foodEmoji(r.name)}</span>`).join('')
    : `<span class="b3__thumb b3__thumb--empty">${ICON.edit}</span>`;
};
function book3dHTML(b, i) {
  return `
    <li class="flow__item" data-i="${i}">
      <a class="b3 tone-${bookTone(b)}" href="${bookHref(b)}" style="--t:${bookThick(b)}px" aria-label="${esc(b.name)}, ${countText(b.recipes.length)}">
        <span class="b3__book">
          <span class="b3__face b3__front">
            <span class="b3__hinge" aria-hidden="true"></span>
            ${b.key === FAV_BOOK ? `<span class="b3__badge" aria-hidden="true">${ICON.heartFill}</span>` : ''}
            <span class="b3__title ${titleSize(b.name)}">${esc(b.name)}</span>
            <span class="b3__count">${countText(b.recipes.length)}</span>
            <span class="b3__thumbs" aria-hidden="true">${thumbsHTML(b)}</span>
            <span class="b3__sheen" aria-hidden="true"></span>
          </span>
          <span class="b3__face b3__spine" aria-hidden="true"><span>${esc(b.name)}</span></span>
          <span class="b3__face b3__pages" aria-hidden="true"></span>
          <span class="b3__face b3__top" aria-hidden="true"></span>
          <span class="b3__face b3__back" aria-hidden="true"></span>
        </span>
      </a>
    </li>`;
}
// lombada na estante: altura e grossura variam para parecer uma estante de verdade
function spineHTML(b, i) {
  const h = 150 + (hue(b.name + 'h') % 5) * 11;
  const w = 50 + Math.min(b.recipes.length, 10) * 3;
  return `
    <li class="spines__slot" style="--i:${i}">
      <a class="spine tone-${bookTone(b)}" href="${bookHref(b)}" style="--h:${h}px;--w:${w}px" aria-label="${esc(b.name)}, ${countText(b.recipes.length)}">
        <span class="spine__band" aria-hidden="true"></span>
        <span class="spine__name">${esc(b.name)}</span>
        <span class="spine__n" aria-hidden="true">${b.key === FAV_BOOK ? ICON.heartFill : b.recipes.length}</span>
      </a>
    </li>`;
}

function renderHome() {
  state.backTo = null;
  const shelf = buildShelf(state.recipes, getBooks().list);
  varyBookTones(shelf);

  $app.innerHTML = `
    <header class="home-hero" id="home-hero" style="${headerVars(getHeaderColor())}">
      <div class="wrap">
        <div class="home-hero__top">
          <span class="home-hero__mark" aria-hidden="true">${ICON.asterisk}</span>
          ${state.recipes.length ? `<div class="home-hero__actions">
            <button class="glass-btn" id="search-toggle" aria-label="Buscar receita">${ICON.search}</button>
          </div>` : ''}
        </div>
        <h1 class="home-hero__title ${nameSize(state.name)}">Hi, ${esc(state.name)}</h1>
        <p class="home-hero__sub">Welcome to your cookbook</p>
        ${state.recipes.length ? `
          <label class="search search--glass" id="search-box" ${state.query ? '' : 'hidden'}>
            ${ICON.search}
            <input type="search" id="search" placeholder="Buscar em todos os livros" value="${esc(state.query)}" enterkeyhint="search" autocomplete="off">
          </label>` : ''}
      </div>
    </header>

    <div class="wrap" id="list-area"></div>

    <section class="books" id="books" aria-label="Sua estante">
      <div class="stage" id="stage">
        <div class="stage__glow" aria-hidden="true"></div>
        <div class="wrap stage__head">
          <div>
            <p class="stage__kicker">Sua estante</p>
            <h2 class="stage__title">${shelf.length ? `${shelf.length} ${shelf.length === 1 ? 'livro' : 'livros'}` : 'Comece um livro'}</h2>
          </div>
          <button class="stage__new" id="new-book" aria-label="Novo livro">${ICON.plus}</button>
        </div>
        <ul class="flow" id="flow">
          ${shelf.map(book3dHTML).join('')}
          <li class="flow__item" data-i="${shelf.length}">
            <button class="b3 b3--new" id="new-book-2">
              <span class="b3__book"><span class="b3__face b3__front">
                <span class="b3__plus">${ICON.plus}</span>
                <span class="b3__title">Novo livro</span>
              </span></span>
            </button>
          </li>
        </ul>
        <div class="stage__plank" aria-hidden="true"></div>
        <div class="wrap stage__info" id="stage-info" aria-live="polite"></div>
        ${shelf.length ? `
          <div class="wrap stage__sub"><h3>Toda a estante</h3></div>
          <ul class="spines wrap">${shelf.map(spineHTML).join('')}</ul>` : ''}
        ${!state.recipes.length ? `<p class="wrap books__hint">Toque no <strong>+</strong> para guardar a primeira receita, ou crie um livro para organizar.</p>` : ''}
      </div>
    </section>

    <footer class="home-footer">
      <div class="home-footer__btns">
        <button class="bg-btn" id="color-toggle" aria-expanded="false"><span class="bg-btn__dot" style="${headerVars(getHeaderColor())}"></span>Trocar cor</button>
        <button class="bg-btn" id="name-change">${ICON.edit}Trocar nome</button>
      </div>
      <div class="swatches" id="swatches" hidden>
        ${Object.entries(HEADER_COLORS).map(([k, v]) => `
          <button class="swatch ${k === getHeaderColor() ? 'is-active' : ''}" data-color="${k}" style="${headerVars(k)}" aria-label="${v.name}" title="${v.name}"></button>`).join('')}
      </div>
      ${cloud && state.user ? `<p class="account">Conectada como ${esc(state.user)} · <button class="account__out" id="logout">Sair</button></p>` : ''}
    </footer>

    <button class="fab" id="fab" aria-label="Adicionar receita">${ICON.plus}</button>
  `;

  const colorToggle = $app.querySelector('#color-toggle');
  const swatches = $app.querySelector('#swatches');
  colorToggle.onclick = () => {
    swatches.hidden = !swatches.hidden;
    colorToggle.setAttribute('aria-expanded', !swatches.hidden);
  };
  swatches.querySelectorAll('[data-color]').forEach((b) => b.onclick = () => {
    const k = b.dataset.color;
    setHeaderColor(k);
    $app.querySelector('#home-hero').setAttribute('style', headerVars(k));
    colorToggle.querySelector('.bg-btn__dot').setAttribute('style', headerVars(k));
    swatches.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('is-active', x === b));
  });
  $app.querySelector('#name-change').onclick = () => renderWelcome(() => renderHome(), true);
  $app.querySelector('#new-book').onclick = () => openBookSheet();
  $app.querySelector('#new-book-2').onclick = () => openBookSheet();
  setupFlow(shelf);
  const logout = $app.querySelector('#logout');
  if (logout) logout.onclick = async () => {
    if (!confirm('Sair da sua conta neste aparelho?')) return;
    await auth.signOut();
    location.reload();
  };
  $app.querySelector('#fab').onclick = () => go('/nova');

  // busca: troca os livros pela lista de receitas encontradas
  const searchToggle = $app.querySelector('#search-toggle');
  const box = $app.querySelector('#search-box');
  const search = $app.querySelector('#search');
  const showResults = () => {
    const on = !!state.query.trim();
    $app.querySelector('#books').hidden = on;
    if (on) drawList(); else $app.querySelector('#list-area').innerHTML = '';
  };
  if (searchToggle) searchToggle.onclick = () => {
    box.hidden = !box.hidden;
    if (!box.hidden) search.focus();
    else if (state.query) { state.query = ''; search.value = ''; showResults(); }
  };
  if (search) {
    search.addEventListener('input', () => { state.query = search.value; showResults(); });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.blur(); });
  }
  if (state.query) showResults();
}

// vitrine: o livro do centro fica de frente; os dos lados giram como numa estante de loja
function setupFlow(shelf) {
  const flow = $app.querySelector('#flow');
  const stage = $app.querySelector('#stage');
  const info = $app.querySelector('#stage-info');
  const items = [...flow.children];
  let active = -1;
  const setActive = (i) => {
    active = i;
    items.forEach((el, k) => el.classList.toggle('is-active', k === i));
    const book = items[i].querySelector('.b3');
    stage.style.setProperty('--glow', getComputedStyle(book).getPropertyValue('--tone-ink').trim() || '#888');
    const b = shelf[i];
    info.innerHTML = b ? `
      <div class="stage__card">
        <p class="stage__pos">${String(i + 1).padStart(2, '0')} <span>/ ${String(shelf.length).padStart(2, '0')}</span></p>
        <h3 class="stage__name">${esc(b.name)}</h3>
        <p class="stage__meta">${countText(b.recipes.length)}${b.recipes.length ? ` · ${b.recipes.slice(0, 2).map((r) => esc(r.name)).join(', ')}${b.recipes.length > 2 ? '…' : ''}` : ''}</p>
        <a class="stage__open" href="${bookHref(b)}">Abrir livro ${ICON.chevron}</a>
      </div>` : `
      <div class="stage__card">
        <p class="stage__pos">Novo</p>
        <h3 class="stage__name">Um livro só seu</h3>
        <p class="stage__meta">Natal, Air fryer, Receitas da vó…</p>
        <button class="stage__open" id="new-book-3">Criar livro ${ICON.plus}</button>
      </div>`;
    const nb = info.querySelector('#new-book-3');
    if (nb) nb.onclick = () => openBookSheet();
  };
  const update = () => {
    const c = flow.scrollLeft + flow.clientWidth / 2;
    let best = 0; let bd = Infinity;
    items.forEach((el, i) => {
      const d = (el.offsetLeft + el.offsetWidth / 2 - c) / el.offsetWidth;
      const cd = Math.max(-2.5, Math.min(2.5, d));
      el.style.setProperty('--d', cd.toFixed(3));
      el.style.setProperty('--ad', Math.abs(cd).toFixed(3));
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
    });
    if (best !== active) setActive(best);
  };
  let raf = 0;
  flow.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
  // tocar num livro de lado traz ele pro centro; o do centro abre
  items.forEach((el, i) => el.querySelector('.b3').addEventListener('click', (e) => {
    if (i === active) return;
    e.preventDefault(); e.stopImmediatePropagation();
    flow.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - flow.clientWidth / 2, behavior: 'smooth' });
  }, true));
  update();
}

function drawList() {
  const area = $app.querySelector('#list-area');
  const list = filterRecipes(state.recipes, { query: state.query });
  area.innerHTML = list.length
    ? `<ul class="recipe-list">${list.map(cardHTML).join('')}</ul>`
    : `<div class="empty"><div class="empty__art" aria-hidden="true">🔍</div><h2 class="empty__title">Nada encontrado</h2><p class="empty__text">Tente outra palavra.</p></div>`;
}

/* ---------- livro aberto ---------- */
function renderBook(key) {
  const books = getBooks();
  const book = buildShelf(state.recipes, books.list).find((b) => b.key === key);
  if (!book) return go('/', true);
  state.backTo = `/livro/${encodeURIComponent(key)}`;
  const realLabel = key !== FAV_BOOK && key !== LOOSE_BOOK;
  const created = books.list.some((n) => n.toLowerCase() === key);
  const tone = bookTone(book);

  $app.innerHTML = `
    <header class="book-hero tone-${tone}">
      <div class="wrap">
        <div class="book-hero__bar">
          <button class="circle-btn" id="back" aria-label="Voltar para os livros">${ICON.back}</button>
          ${realLabel ? `<button class="circle-btn" id="book-paint" aria-label="Cor do livro" aria-expanded="false"><span class="book-hero__dot"></span></button>` : ''}
        </div>
        <div class="book-hero__main">
          <span class="mbook mbook--mini tone-${tone}" aria-hidden="true">
            <span class="mbook__pages"></span>
            <span class="mbook__cover"><span class="mbook__spine"></span>${key === FAV_BOOK ? ICON.heartFill : ICON.asterisk}</span>
          </span>
          <div>
            <h1 class="book-hero__title">${esc(book.name)}</h1>
            <p class="book-hero__count">${countText(book.recipes.length)}</p>
          </div>
        </div>
        ${realLabel ? `
          <div class="book-hero__palette" id="book-palette" hidden>
            ${TONES.map((name, t) => `<button type="button" class="label-dot tone-${t} ${tone === t ? 'is-active' : ''}" data-tone="${t}" aria-label="${name}" title="${name}"></button>`).join('')}
          </div>` : ''}
      </div>
    </header>

    <div class="wrap book-body">
      ${book.recipes.length
        ? `<ul class="recipe-list">${book.recipes.map(cardHTML).join('')}</ul>`
        : `<div class="empty"><div class="empty__art" aria-hidden="true">📖</div><h2 class="empty__title">Livro em branco</h2><p class="empty__text">Que tal colocar a primeira receita?</p></div>`}
      ${key !== FAV_BOOK ? `<button class="btn-dark book-body__add" id="book-add">${ICON.plus}Nova receita neste livro</button>` : ''}
      ${created && !book.recipes.length ? `<button class="book-body__remove" id="book-remove">Apagar este livro</button>` : ''}
    </div>`;

  $app.querySelector('#back').onclick = () => go('/');
  const add = $app.querySelector('#book-add');
  if (add) add.onclick = () => { state.newLabel = realLabel ? book.name : null; go('/nova'); };
  const paint = $app.querySelector('#book-paint');
  if (paint) {
    const pal = $app.querySelector('#book-palette');
    paint.onclick = () => { pal.hidden = !pal.hidden; paint.setAttribute('aria-expanded', !pal.hidden); };
    pal.querySelectorAll('[data-tone]').forEach((btn) => btn.onclick = () => {
      setLabelColor(book.name, +btn.dataset.tone);
      renderBook(key);
      $app.querySelector('#book-palette').hidden = false;
    });
  }
  const remove = $app.querySelector('#book-remove');
  if (remove) remove.onclick = () => {
    saveBooks({ list: getBooks().list.filter((n) => n.toLowerCase() !== key) });
    toast('Livro apagado');
    go('/');
  };
}

/* ---------- criar livro novo ---------- */
function openBookSheet() {
  document.querySelector('.sheet-backdrop')?.remove();
  let tone = Math.floor(Math.random() * TONES.length);
  const el = document.createElement('div');
  el.className = 'sheet-backdrop';
  el.innerHTML = `
    <form class="sheet book-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" novalidate>
      <span class="sheet__grip" aria-hidden="true"></span>
      <div class="sheet__head">
        <h2 class="sheet__title" id="sheet-title">Novo livro</h2>
        <button class="sheet__close" type="button" id="sheet-close" aria-label="Fechar">${ICON.x}</button>
      </div>
      <div class="book-sheet__preview">
        <span class="mbook mbook--preview tone-${tone}" id="bp-book">
          <span class="mbook__pages" aria-hidden="true"></span>
          <span class="mbook__cover">
            <span class="mbook__spine" aria-hidden="true"></span>
            <span class="mbook__title" id="bp-title">Meu livro</span>
            <span class="mbook__count">Em branco</span>
            <span class="mbook__thumbs"><span class="mbook__thumb mbook__thumb--empty">${ICON.edit}</span></span>
          </span>
        </span>
      </div>
      <input class="input" id="book-name" placeholder="Nome do livro (ex.: Doces da vó)" maxlength="${BOOK_NAME_MAX}" autocomplete="off" enterkeyhint="done">
      <div class="book-sheet__dots">
        ${TONES.map((name, t) => `<button type="button" class="label-dot tone-${t} ${t === tone ? 'is-active' : ''}" data-tone="${t}" aria-label="${name}" title="${name}"></button>`).join('')}
      </div>
      <p class="field__error" id="book-error" role="alert"></p>
      <button class="btn-dark sheet__go" type="submit">Criar livro</button>
    </form>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-open'));
  const close = () => { el.classList.remove('is-open'); setTimeout(() => el.remove(), 250); };
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('#sheet-close').onclick = close;
  const input = el.querySelector('#book-name');
  const preview = el.querySelector('#bp-book');
  setTimeout(() => input.focus(), 300);
  input.oninput = () => { el.querySelector('#bp-title').textContent = input.value.trim() || 'Meu livro'; };
  el.querySelectorAll('[data-tone]').forEach((b) => b.onclick = () => {
    preview.classList.remove(`tone-${tone}`);
    tone = +b.dataset.tone;
    preview.classList.add(`tone-${tone}`);
    el.querySelectorAll('[data-tone]').forEach((x) => x.classList.toggle('is-active', x === b));
  });
  el.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const name = input.value.replace(/\s+/g, ' ').trim().slice(0, BOOK_NAME_MAX);
    const err = el.querySelector('#book-error');
    const fail = (m) => { err.textContent = m; err.style.display = 'block'; };
    if (!name) return fail('Dê um nome para o livro.');
    if (buildShelf(state.recipes, getBooks().list).some((b) => b.name.toLowerCase() === name.toLowerCase())) return fail('Já existe um livro com esse nome.');
    saveBooks({ list: [...getBooks().list, name] });
    setLabelColor(name, tone);
    close();
    renderHome();
    toast('Livro criado ✓');
  };
}

function galleryHTML(r) {
  return `
    <li>
      <a class="gallery__item" href="#/r/${r.id}">
        <div class="gallery__img thumb tone-${hue(r.name)}">${r.thumb ? `<img src="${r.thumb}" alt="" loading="lazy">` : foodEmoji(r.name)}</div>
        <span class="gallery__name">${esc(r.name)}</span>
      </a>
    </li>`;
}

function cardHTML(r) {
  const photo = r.thumb
    ? `<img src="${r.thumb}" alt="" loading="lazy">`
    : foodEmoji(r.name);
  return `
    <li>
      <a class="card" href="#/r/${r.id}">
        <div class="thumb tone-${hue(r.name)}">${photo}</div>
        <div class="card__body">
          <h2 class="card__name">${esc(r.name)}${r.favorite ? `<span class="card__fav">${ICON.heartFill}</span>` : ''}</h2>
          ${r.labels.length
            ? `<div class="tags">${r.labels.map(tagHTML).join('')}</div>`
            : `<span class="card__nolabel">Sem labels</span>`}
          ${madeCount(r) ? `<p class="card__made">feita ${madeCount(r)} ${madeCount(r) === 1 ? 'vez' : 'vezes'}</p>` : ''}
        </div>
        <span class="card__chev">${ICON.chevron}</span>
      </a>
    </li>`;
}

/* ================================================================
   RECEITA ABERTA
   ================================================================ */
function renderDetail(id) {
  const r = state.recipes.find((x) => x.id === id);
  if (!r) return go('/', true);

  if (!state.checks.has(id)) state.checks.set(id, { ing: new Set(), step: new Set() });
  const checks = state.checks.get(id);
  const k = state.scale.get(id) || 1;
  const tone = hue(r.name);
  // número de cada passo, pulando as seções (1, 2, 3… seguido)
  const stepNum = {};
  let n = 0;
  r.steps.forEach((t, i) => { if (!isSection(t)) stepNum[i] = ++n; });

  $app.innerHTML = `
    <div class="hero tone-${tone}">
      ${r.photo || r.hasPhoto
        ? `<img id="hero-img" src="${r.photo || r.thumb || ''}" alt="Foto de ${esc(r.name)}" class="${r.photo ? '' : 'is-loading'}">`
        : foodEmoji(r.name)}
      <div class="hero__bar">
        <button class="circle-btn" id="back" aria-label="Voltar">${ICON.back}</button>
        <div class="hero__actions">
          <button class="circle-btn" id="save-recipe" aria-label="Compartilhar receita">${ICON.share}</button>
          <button class="circle-btn ${r.favorite ? 'is-fav' : ''}" id="fav" aria-label="Favoritar" aria-pressed="${!!r.favorite}">${ICON.heart}</button>
        </div>
      </div>
    </div>

    <article class="wrap detail">
      <h1 class="detail__name">${esc(r.name)}</h1>
      ${r.labels.length ? `<div class="tags tags--lg">${r.labels.map(tagHTML).join('')}</div>` : ''}

      <div class="stats">
        <div class="stat">${ICON.basket}<span class="stat__label">Ingredientes</span><span class="stat__value">${plural(countItems(r.ingredients), 'item', 'itens')}</span></div>
        <div class="stat">${ICON.steps}<span class="stat__label">Preparo</span><span class="stat__value">${plural(countItems(r.steps), 'passo', 'passos')}</span></div>
        <button class="stat stat--btn" id="made-stat">${ICON.book}<span class="stat__label">Já fiz</span><span class="stat__value">${plural(madeCount(r), 'vez', 'vezes')}</span></button>
      </div>

      ${r.ingredients.length ? `
        <div class="portions portions--top">
          <span class="portions__label">Quanto da receita?</span>
          <div class="portions__opts" role="group" aria-label="Quanto da receita">
            ${PORTIONS.map((p) => `<button class="portion ${Math.abs(p.v - k) < 1e-9 ? 'is-active' : ''}" data-portion="${p.v}" aria-pressed="${Math.abs(p.v - k) < 1e-9}">${p.label}</button>`).join('')}
          </div>
          ${k !== 1 ? `<p class="portions__note">Quantidades ajustadas para <strong>${portionLabel(k)}</strong>. Confira tempos e forma de assar.</p>` : ''}
        </div>
      ` : ''}

      ${r.ingredients.length ? `
        <h2 class="section-title">Ingredientes (${countItems(r.ingredients)}) <small id="ing-count"></small></h2>
        <ul class="items">
          ${r.ingredients.map((t, i) => isSection(t) ? `<li class="items__section">${esc(sectionName(t))}</li>` : `
            <li class="${r.ingredients.slice(0, i).some(isSection) ? 'in-section' : ''}"><button class="item tone-${(tone + i) % 6} ${checks.ing.has(i) ? 'is-done' : ''}" data-ing="${i}" aria-pressed="${checks.ing.has(i)}">
              <span class="item__mark">${checks.ing.has(i) ? ICON.check : DOT}</span><span class="item__text">${scaleText(t, k)}</span>
            </button></li>`).join('')}
        </ul>` : ''}

      ${r.steps.length ? `
        <h2 class="section-title">Modo de preparo (${countItems(r.steps)}) <small id="step-count"></small></h2>
        <ol class="items">
          ${r.steps.map((t, i) => isSection(t) ? `<li class="items__section">${esc(sectionName(t))}</li>` : `
            <li><button class="item item--step ${checks.step.has(i) ? 'is-done' : ''}" data-step="${i}" aria-pressed="${checks.step.has(i)}">
              <span class="item__mark">${stepNum[i]}</span><span class="item__text">${scaleStep(t, k)}${stepNote(t, k) ? `<em class="step-note">${stepNote(t, k)}</em>` : ''}</span>
            </button></li>`).join('')}
        </ol>` : ''}

      ${r.notes.trim() ? `
        <h2 class="section-title">Observações</h2>
        <p class="notes">${esc(r.notes)}</p>` : ''}

      ${r.source?.trim() ? `
        <h2 class="section-title">Fonte</h2>
        <div class="source"><span class="source__icon">${ICON.link}</span><p class="source__text">${linkify(r.source)}</p></div>` : ''}

      <button class="link-btn" id="reset" hidden>Desmarcar tudo</button>

      ${diaryHTML(r)}
    </article>

    <div class="bottom-bar">
      <button class="btn-dark" id="edit">${ICON.edit}Editar receita</button>
    </div>
  `;

  const $ = (s) => $app.querySelector(s);
  const updateCounts = () => {
    if ($('#ing-count')) $('#ing-count').textContent = checks.ing.size ? `${checks.ing.size} ${checks.ing.size === 1 ? 'separado' : 'separados'}` : '';
    if ($('#step-count')) $('#step-count').textContent = checks.step.size ? `${checks.step.size} ${checks.step.size === 1 ? 'feito' : 'feitos'}` : '';
    $('#reset').hidden = !(checks.ing.size || checks.step.size);
  };
  updateCounts();

  $app.querySelectorAll('[data-portion]').forEach((btn) => {
    btn.onclick = () => {
      const y = window.scrollY;
      state.scale.set(id, +btn.dataset.portion);
      renderDetail(id);
      window.scrollTo(0, y);
    };
  });

  bindDiary(r);

  if (!r.photo && r.hasPhoto) {
    db.photo(r.id).then((p) => {
      if (!p) return;
      r.photo = p;
      const img = $('#hero-img');
      if (img) { img.src = p; img.classList.remove('is-loading'); }
    }).catch(() => {});
  }

  $('#back').onclick = () => go(state.backTo || '/');
  $('#save-recipe').onclick = () => openSaveSheet(r, k);
  $('#edit').onclick = () => go(`/editar/${id}`);
  $('#reset').onclick = () => { checks.ing.clear(); checks.step.clear(); renderDetail(id); };
  $('#fav').onclick = async () => {
    r.favorite = !r.favorite;
    const btn = $('#fav');
    btn.classList.toggle('is-fav', r.favorite);
    btn.setAttribute('aria-pressed', r.favorite);
    try { await db.put(r); toast(r.favorite ? 'Adicionada às favoritas ♥' : 'Removida das favoritas'); }
    catch { toast('Não consegui salvar 😕'); }
  };

  const bindToggle = (attr, set, label, keepLabel = false) => {
    $app.querySelectorAll(`[data-${attr}]`).forEach((btn) => {
      btn.onclick = () => {
        const i = +btn.dataset[attr];
        set.has(i) ? set.delete(i) : set.add(i);
        const done = set.has(i);
        btn.classList.toggle('is-done', done);
        btn.setAttribute('aria-pressed', done);
        btn.querySelector('.item__mark').innerHTML = done && !keepLabel ? ICON.check : label(i);
        updateCounts();
      };
    });
  };
  bindToggle('ing', checks.ing, () => DOT);
  bindToggle('step', checks.step, (i) => stepNum[i], true);
}

/* ---------- Diary: relatos de cada vez que a receita foi feita ---------- */
function diaryHTML(r) {
  const open = state.diaryOpen.has(r.id);
  const n = madeCount(r);
  const entries = [...(r.diary || [])].sort((a, b) => b.date.localeCompare(a.date));
  const avg = avgStars(r);
  return `
    <section class="diary ${open ? 'is-open' : ''}" id="diary">
      <button class="diary__tab" id="diary-toggle" aria-expanded="${open}">
        <span class="diary__icon">${ICON.book}</span>
        <span class="diary__title">Diary<small>${n ? `${n} ${n === 1 ? 'relato' : 'relatos'}` : 'Nenhum relato ainda'}</small></span>
        ${n ? `<span class="diary__avg">${ICON.star}${avg.toFixed(1).replace('.', ',')}</span>` : ''}
        <span class="diary__chev">${ICON.chevron}</span>
      </button>
      ${open ? `
        <div class="diary__body">
          ${state.writing === r.id ? `
            <form class="entry-form" id="entry-form">
              <p class="entry-form__date">${fmtDate(new Date().toISOString())}</p>
              <p class="entry-form__q">Como ficou?</p>
              <div class="star-pick" id="star-pick" role="radiogroup" aria-label="Estrelas">
                ${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="star-btn" data-star="${i}" role="radio" aria-checked="false" aria-label="${i} ${i === 1 ? 'estrela' : 'estrelas'}">${ICON.star}</button>`).join('')}
              </div>
              <p class="field__error" id="star-error">Escolha quantas estrelas</p>
              <textarea class="input textarea" id="entry-text" rows="4" placeholder="Como foi? Mudou algo? O que faria diferente?"></textarea>
              <div class="entry-form__actions">
                <button type="button" class="add-row" id="entry-cancel">Cancelar</button>
                <button type="submit" class="btn-dark btn-dark--sm">${ICON.check}Salvar</button>
              </div>
            </form>`
          : `<button class="add-row add-row--dark" id="entry-new">${ICON.plus}Fiz hoje! Escrever no diary</button>`}
          ${entries.length ? `
            <ul class="entries">
              ${entries.map((e) => `
                <li class="entry">
                  <div class="entry__head">
                    ${starsHTML(e.stars)}
                    <span class="entry__date">${fmtDate(e.date)}</span>
                  </div>
                  ${e.text ? `<p class="entry__text">${esc(e.text)}</p>` : ''}
                  <button class="entry__del" data-del-entry="${e.id}" aria-label="Apagar relato">${ICON.trash}</button>
                </li>`).join('')}
            </ul>` : (state.writing === r.id ? '' : '<p class="diary__empty">Quando fizer a receita, conte aqui como foi.</p>')}
        </div>` : ''}
    </section>`;
}

function bindDiary(r) {
  const $ = (s) => $app.querySelector(s);
  const rerender = (scrollToDiary = false) => {
    const y = window.scrollY;
    renderDetail(r.id);
    if (scrollToDiary) $('#diary').scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo(0, y);
  };

  $('#diary-toggle').onclick = () => {
    if (state.diaryOpen.has(r.id)) { state.diaryOpen.delete(r.id); if (state.writing === r.id) state.writing = null; }
    else state.diaryOpen.add(r.id);
    rerender();
  };
  $('#made-stat').onclick = () => { state.diaryOpen.add(r.id); rerender(true); };

  const newBtn = $('#entry-new');
  if (newBtn) newBtn.onclick = () => {
    state.writing = r.id;
    rerender();
    $('#entry-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const form = $('#entry-form');
  if (form) {
    let stars = 0;
    const btns = [...form.querySelectorAll('[data-star]')];
    btns.forEach((b) => b.onclick = () => {
      stars = +b.dataset.star;
      btns.forEach((x) => {
        const on = +x.dataset.star <= stars;
        x.classList.toggle('on', on);
        x.setAttribute('aria-checked', +x.dataset.star === stars);
      });
      $('#star-error').style.display = 'none';
    });
    $('#entry-cancel').onclick = () => { state.writing = null; rerender(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (!stars) { $('#star-error').style.display = 'block'; return; }
      const entry = { id: uid(), date: new Date().toISOString(), stars, text: $('#entry-text').value.trim() };
      r.diary = [...(r.diary || []), entry];
      try {
        await db.put(r);
        state.writing = null;
        toast('Anotado no diary ✓');
        rerender();
      } catch {
        r.diary = r.diary.filter((x) => x.id !== entry.id);
        toast('Não consegui salvar 😕');
      }
    };
  }

  $app.querySelectorAll('[data-del-entry]').forEach((b) => b.onclick = async () => {
    if (!confirm('Apagar este relato do diary?')) return;
    r.diary = (r.diary || []).filter((x) => x.id !== b.dataset.delEntry);
    await db.put(r);
    rerender();
  });
}

/* ================================================================
   NOVA / EDITAR RECEITA
   ================================================================ */
function renderForm(id) {
  const existing = id ? state.recipes.find((x) => x.id === id) : null;
  if (id && !existing) return go('/', true);

  const f = {
    labels: existing ? [...existing.labels] : (state.newLabel ? [state.newLabel] : []),
    photo: existing?.photo || null,
    thumb: existing?.thumb || null,
    hasPhoto: !!(existing?.photo || existing?.hasPhoto),
    changed: false, // a foto foi trocada/removida?
  };
  let dirty = false;
  state.newLabel = null;

  $app.innerHTML = `
    <header class="wrap form-head">
      <button class="circle-btn" id="cancel" aria-label="Cancelar">${ICON.back}</button>
      <h1 class="page-title">${existing ? 'Editar receita' : 'Nova receita'}</h1>
      <span></span>
    </header>

    <form class="wrap form" id="form" novalidate autocomplete="off">
      ${!existing && cloud ? `
        <div class="import" id="import">
          <div class="import__head">
            <span class="import__icon">${ICON.link}</span>
            <div><p class="import__title">Importar de um link</p><p class="import__sub">ReciMe, TikTok ou site de receitas: preenche tudo sozinho</p></div>
          </div>
          <div class="import__row">
            <input class="input" id="import-url" placeholder="Cole o link aqui" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">
            <button type="button" class="btn-dark btn-dark--sm" id="import-btn">Importar</button>
          </div>
          <p class="field__error" id="import-error"></p>
        </div>` : ''}
      <label class="photo-picker">
        <input type="file" accept="image/*" class="sr-only" id="photo-input">
        <div class="photo-picker__inner" id="photo-preview"></div>
      </label>

      <div class="field" id="name-field">
        <label class="field__label" for="name">Nome</label>
        <input class="input" id="name" placeholder="Ex.: Bolo de cenoura da vó" value="${esc(existing?.name || '')}" enterkeyhint="next" autocapitalize="sentences">
        <p class="field__error">Dê um nome para a receita</p>
      </div>

      <div class="field">
        <span class="field__label">Labels</span>
        <div class="labels-box">
          <div class="tags tags--edit" id="label-chips"></div>
          <input class="input" id="label-input" placeholder="Digite e toque em OK (ex.: doce)" enterkeyhint="done" autocapitalize="none">
        </div>
        <div class="label-palette" id="label-palette" hidden></div>
        <p class="field__hint" id="label-hint">Toque no nome de uma label para trocar a cor.</p>
        <div class="suggest" id="label-suggest"></div>
      </div>

      <div class="field">
        <span class="field__label">Ingredientes</span>
        <div class="rows" id="ing-rows"></div>
        <div class="add-btns">
          <button type="button" class="add-row" id="add-ing">${ICON.plus}Ingrediente</button>
          <button type="button" class="add-row add-row--section" id="add-ing-sec">${ICON.plus}Seção</button>
        </div>
      </div>

      <div class="field">
        <span class="field__label">Modo de preparo</span>
        <div class="rows rows--steps" id="step-rows"></div>
        <div class="add-btns">
          <button type="button" class="add-row" id="add-step">${ICON.plus}Passo</button>
          <button type="button" class="add-row add-row--section" id="add-step-sec">${ICON.plus}Seção</button>
        </div>
      </div>

      <div class="field">
        <label class="field__label" for="notes">Observações</label>
        <textarea class="input textarea" id="notes" rows="3" placeholder="Dicas, substituições, rendimento…">${esc(existing?.notes || '')}</textarea>
      </div>

      <div class="field">
        <label class="field__label" for="source">Fonte</label>
        <input class="input" id="source" placeholder="Site, livro, quem te passou…" value="${esc(existing?.source || '')}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
        <p class="field__hint">Se for um site, cole o link — ele vira clicável.</p>
      </div>

      ${existing ? `<button type="button" class="danger-btn" id="delete">${ICON.trash}Excluir receita</button>` : ''}
    </form>

    <div class="bottom-bar">
      <button class="btn-dark" id="save" type="submit" form="form">${ICON.check}Salvar receita</button>
    </div>
  `;

  const $ = (s) => $app.querySelector(s);
  const form = $('#form');
  form.addEventListener('input', () => { dirty = true; });

  /* --- foto --- */
  const preview = $('#photo-preview');
  const drawPhoto = () => {
    preview.innerHTML = f.hasPhoto
      ? `<img src="${f.photo || f.thumb}" alt="Foto da receita">
         <div class="photo-picker__actions">
           <span class="pill">${ICON.camera}Trocar</span>
           <button type="button" class="pill" id="photo-remove">${ICON.x}Remover</button>
         </div>`
      : `<div class="photo-picker__empty">${ICON.camera}<strong>Adicionar foto</strong><span>Câmera ou galeria</span></div>`;
    const rm = $('#photo-remove');
    if (rm) rm.onclick = (e) => { e.preventDefault(); e.stopPropagation(); f.photo = f.thumb = null; f.hasPhoto = false; f.changed = true; dirty = true; drawPhoto(); };
  };
  drawPhoto();
  if (existing && f.hasPhoto && !f.photo) {
    db.photo(existing.id).then((p) => { if (p && !f.changed) { f.photo = p; drawPhoto(); } }).catch(() => {});
  }
  $('#photo-input').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    preview.classList.add('is-loading');
    try {
      Object.assign(f, await processPhoto(file), { hasPhoto: true, changed: true });
      dirty = true;
      drawPhoto();
    } catch {
      toast('Não consegui abrir essa foto 😕');
    } finally {
      preview.classList.remove('is-loading');
      e.target.value = '';
    }
  };

  /* --- labels --- */
  const chips = $('#label-chips');
  const labelInput = $('#label-input');
  const suggest = $('#label-suggest');
  const palette = $('#label-palette');
  let painting = null; // label com a paleta de cores aberta
  const drawLabels = () => {
    if (painting && !f.labels.includes(painting)) painting = null;
    chips.innerHTML = f.labels.map((l, i) => `
      <span class="tag tone-${labelTone(l)} tag--removable ${painting === l ? 'is-painting' : ''}">
        <button type="button" class="tag__name" data-paint="${i}" aria-label="Mudar cor de ${esc(l)}">${esc(l)}</button>
        <button type="button" class="tag__rm" data-rm="${i}" aria-label="Remover ${esc(l)}">${ICON.x}</button>
      </span>`).join('');
    palette.hidden = !painting;
    $('#label-hint').hidden = !f.labels.length || !!painting;
    palette.innerHTML = painting ? `
      <span class="label-palette__hint">Cor de <strong>${esc(painting)}</strong></span>
      <div class="label-palette__dots">
        ${TONES.map((name, t) => `<button type="button" class="label-dot tone-${t} ${labelTone(painting) === t ? 'is-active' : ''}" data-tone="${t}" aria-label="${name}" title="${name}"></button>`).join('')}
      </div>` : '';
    palette.querySelectorAll('[data-tone]').forEach((b) => b.onclick = () => { setLabelColor(painting, +b.dataset.tone); drawLabels(); });
    chips.querySelectorAll('[data-paint]').forEach((b) => b.onclick = () => {
      const l = f.labels[+b.dataset.paint];
      painting = painting === l ? null : l;
      drawLabels();
    });
    const chosen = new Set(f.labels.map((l) => l.toLowerCase()));
    const opts = allLabels().filter((l) => !chosen.has(l.toLowerCase()));
    suggest.innerHTML = opts.length
      ? `<span class="suggest__hint">Já usadas:</span>${opts.map((l) => `<button type="button" class="tag tone-${labelTone(l)} tag--add" data-add="${esc(l)}">+ ${esc(l)}</button>`).join('')}`
      : '';
    chips.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { f.labels.splice(+b.dataset.rm, 1); dirty = true; drawLabels(); });
    suggest.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => addLabel(b.dataset.add));
  };
  const addLabel = (raw) => {
    const l = raw.trim().replace(/\s+/g, ' ');
    if (l && !f.labels.some((x) => x.toLowerCase() === l.toLowerCase())) { f.labels.push(l); dirty = true; }
    drawLabels();
  };
  labelInput.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ',') && !e.isComposing) {
      e.preventDefault();
      addLabel(labelInput.value);
      labelInput.value = '';
    }
  });
  labelInput.addEventListener('input', () => {
    if (labelInput.value.includes(',')) {
      labelInput.value.split(',').slice(0, -1).forEach(addLabel);
      labelInput.value = labelInput.value.split(',').pop();
    }
  });
  labelInput.addEventListener('blur', () => { if (labelInput.value.trim()) { addLabel(labelInput.value); labelInput.value = ''; } });
  drawLabels();

  /* --- listas: ingredientes e passos --- */
  const ingRows = $('#ing-rows');
  const stepRows = $('#step-rows');
  const markDirty = () => { dirty = true; };
  (existing?.ingredients.length ? existing.ingredients : ['']).forEach((v) => addRow(ingRows, 'ing', v, null, markDirty));
  (existing?.steps.length ? existing.steps : ['']).forEach((v) => addRow(stepRows, 'step', v, null, markDirty));
  $('#add-ing').onclick = () => addRow(ingRows, 'ing', '', null, markDirty, true);
  $('#add-step').onclick = () => addRow(stepRows, 'step', '', null, markDirty, true);
  $('#add-ing-sec').onclick = () => addRow(ingRows, 'ing', SECTION, null, markDirty, true);
  $('#add-step-sec').onclick = () => addRow(stepRows, 'step', SECTION, null, markDirty, true);

  /* --- importar de link --- */
  const importBox = $('#import');
  if (importBox) {
    const urlInput = $('#import-url');
    const btn = $('#import-btn');
    const err = $('#import-error');
    const fail = (msg) => { err.textContent = msg; err.style.display = 'block'; };
    const run = async () => {
      const text = urlInput.value.trim();
      if (!/https?:\/\//i.test(text)) return fail('Cole um link que comece com https://');
      err.style.display = 'none';
      btn.disabled = true;
      btn.textContent = 'Lendo…';
      try {
        const res = await fetch('/api/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.token()}` },
          body: JSON.stringify({ text }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não consegui importar');

        $('#name').value = data.name || '';
        f.labels = [];
        (data.labels || []).forEach(addLabel);
        ingRows.innerHTML = '';
        stepRows.innerHTML = '';
        (data.ingredients?.length ? data.ingredients : ['']).forEach((v) => addRow(ingRows, 'ing', v, null, markDirty));
        (data.steps?.length ? data.steps : ['']).forEach((v) => addRow(stepRows, 'step', v, null, markDirty));
        $('#notes').value = data.notes || '';
        $('#source').value = data.source || '';
        if (data.photo) {
          const blob = await (await fetch(data.photo)).blob();
          Object.assign(f, await processPhoto(blob), { hasPhoto: true, changed: true });
          drawPhoto();
        }
        dirty = true;
        importBox.remove();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast('Receita importada — confira e salve ✓');
      } catch (ex) {
        fail(ex.message === 'Failed to fetch' ? 'Sem internet?' : ex.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Importar';
      }
    };
    btn.onclick = run;
    urlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    urlInput.addEventListener('paste', () => setTimeout(run, 50)); // colou → já importa
  }

  $('#name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); labelInput.focus(); }
  });

  /* --- salvar / cancelar / excluir --- */
  $('#cancel').onclick = () => {
    if (dirty && !confirm('Sair sem salvar? As alterações serão perdidas.')) return;
    go(existing ? `/r/${existing.id}` : '/', true);
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (labelInput.value.trim()) { addLabel(labelInput.value); labelInput.value = ''; }
    const name = $('#name').value.trim();
    const nameField = $('#name-field');
    if (!name) {
      nameField.classList.remove('has-error');
      void nameField.offsetWidth; // reinicia a animação
      nameField.classList.add('has-error');
      $('#name').focus();
      nameField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const readRows = (box) => [...box.querySelectorAll('.row')].map((row) => {
      const v = row.querySelector('.row__input').value.trim();
      return v && row.classList.contains('row--section') ? SECTION + v : v;
    }).filter(Boolean);
    const now = Date.now();
    const recipe = {
      id: existing?.id || uid(),
      name,
      labels: f.labels,
      ingredients: readRows(ingRows),
      steps: readRows(stepRows),
      notes: $('#notes').value.trim(),
      source: $('#source').value.trim(),
      photo: f.photo || undefined,
      thumb: f.thumb,
      hasPhoto: f.hasPhoto,
      favorite: existing?.favorite || false,
      diary: existing?.diary || [],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    const btn = $('#save');
    btn.disabled = true;
    try {
      await db.put(recipe, { withPhoto: f.changed || !existing });
      state.recipes = state.recipes.filter((r) => r.id !== recipe.id).concat(recipe);
      state.checks.delete(recipe.id);
      toast(existing ? 'Receita atualizada ✓' : 'Receita salva ✓');
      go(`/r/${recipe.id}`, true);
    } catch (err) {
      console.error(err);
      btn.disabled = false;
      toast('Não consegui salvar. Tente de novo.');
    }
  };

  const del = $('#delete');
  if (del) del.onclick = async () => {
    if (!confirm(`Excluir "${existing.name}"? Isso não pode ser desfeito.`)) return;
    try { await db.remove(existing.id); } catch (err) { console.error(err); toast('Não consegui excluir. Está sem internet?'); return; }
    state.recipes = state.recipes.filter((r) => r.id !== existing.id);
    toast('Receita excluída');
    go('/', true);
  };

  if (!existing) setTimeout(() => $('#name').focus({ preventScroll: true }), 50);
}

/* Linha editável de lista. Enter cria a próxima; apagar numa linha vazia remove;
   colar várias linhas de uma vez divide em vários itens. */
function addRow(box, kind, value = '', after = null, onChange = () => {}, focus = false) {
  const section = isSection(value);
  if (section) value = sectionName(value);
  const isStep = kind === 'step' && !section;
  const row = document.createElement('div');
  row.className = section ? 'row row--section' : 'row';
  row.innerHTML = `
    <span class="row__mark" aria-hidden="true"></span>
    ${section
      ? `<input class="input row__input" placeholder="Nome da seção (ex.: Recheio)" enterkeyhint="next" autocapitalize="sentences">`
      : isStep
      ? `<textarea class="input row__input" rows="1" placeholder="Descreva o passo" enterkeyhint="next" autocapitalize="sentences"></textarea>`
      : `<input class="input row__input" placeholder="Ex.: 2 xícaras de farinha" enterkeyhint="next" autocapitalize="sentences">`}
    <button type="button" class="row__del" aria-label="Remover">${ICON.x}</button>`;
  const input = row.querySelector('.row__input');
  input.value = value;

  const grow = () => { if (isStep) { input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px'; } };

  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      addRow(box, kind, '', row, onChange, true);
    } else if (e.key === 'Backspace' && input.value === '' && box.children.length > 1) {
      e.preventDefault();
      const prev = row.previousElementSibling || row.nextElementSibling;
      row.remove();
      onChange();
      prev?.querySelector('.row__input')?.focus();
    }
  });
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text') || '';
    const lines = text.split(/\r?\n/)
      .map((l) => l.replace(/^\s*(?:[-•*·]|\d+[.)-])\s*/, '').trim())
      .filter(Boolean)
      .map((l) => (/^[^\d]{2,40}:$/.test(l) ? SECTION + l.slice(0, -1).trim() : l)); // "Recheio:" vira seção
    if (lines.length < 2) return;
    e.preventDefault();
    input.value = (input.value ? input.value + ' ' : '') + (isSection(lines[0]) ? sectionName(lines[0]) : lines[0]);
    grow();
    let last = row;
    for (const l of lines.slice(1)) last = addRow(box, kind, l, last, onChange);
    onChange();
  });
  row.querySelector('.row__del').onclick = () => {
    if (box.children.length > 1) row.remove();
    else input.value = '';
    onChange();
  };

  if (after) after.after(row); else box.appendChild(row);
  requestAnimationFrame(grow);
  if (focus) input.focus();
  return row;
}

/* ---------- início ---------- */
/* ================================================================
   SALVAR COMO IMAGEM OU PDF, OU COMPARTILHAR UM LINK
   ================================================================ */
let exportMod;
// o link precisa do servidor (Vercel + Supabase); no computador de testes também funciona
const canLink = cloud || ['localhost', '127.0.0.1'].includes(location.hostname);

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const t = Object.assign(document.createElement('textarea'), { value: text });
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(t);
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  return ok;
}

function openSaveSheet(r, k) {
  document.querySelector('.sheet-backdrop')?.remove();
  const el = document.createElement('div');
  el.className = 'sheet-backdrop';
  el.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <span class="sheet__grip" aria-hidden="true"></span>
      <div class="sheet__head">
        <h2 class="sheet__title" id="sheet-title">Compartilhar receita</h2>
        <button class="sheet__close" id="sheet-close" aria-label="Fechar">${ICON.x}</button>
      </div>
      <div class="seg${canLink ? ' seg--3' : ''}" role="radiogroup" aria-label="Formato">
        <button class="seg__opt is-active" data-fmt="image" role="radio" aria-checked="true">${ICON.image}Imagem</button>
        <button class="seg__opt" data-fmt="pdf" role="radio" aria-checked="false">${ICON.file}PDF</button>
        ${canLink ? `<button class="seg__opt" data-fmt="link" role="radio" aria-checked="false">${ICON.link}Link</button>` : ''}
      </div>
      <div class="sheet__preview" id="save-preview" aria-live="polite"></div>
      <p class="sheet__hint" id="save-hint"></p>
      <button class="btn-dark sheet__go" id="save-go" disabled>Preparando…</button>
      <button class="sheet__copy" id="save-copy" hidden>${ICON.copy}<span>Copiar link</span></button>
    </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-open'));

  const results = {};
  const urls = [];
  let fmt = 'image';
  const close = () => {
    el.classList.remove('is-open');
    setTimeout(() => { el.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); }, 250);
  };
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('#sheet-close').onclick = close;

  const show = async () => {
    const preview = el.querySelector('#save-preview');
    const goBtn = el.querySelector('#save-go');
    const hint = el.querySelector('#save-hint');
    const copyBtn = el.querySelector('#save-copy');
    const label = fmt === 'pdf' ? 'Salvar PDF' : fmt === 'link' ? 'Compartilhar link' : 'Salvar imagem';
    goBtn.disabled = true;
    goBtn.textContent = 'Preparando…';
    copyBtn.hidden = true;
    hint.textContent = '';
    preview.innerHTML = '<div class="sheet__loading"><span></span><span></span><span></span></div>';
    try {
      if (fmt === 'link') {
        if (!results.link) {
          const resp = await fetch('/api/link', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.token()}` },
            body: JSON.stringify({ id: r.id, color: getHeaderColor() }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(data.error || `Erro ${resp.status}`);
          results.link = data;
        }
        if (el.dataset.fmt !== 'link') return;
        const { url } = results.link;
        const thumb = r.thumb || r.photo;
        const nIng = countItems(r.ingredients), nStep = countItems(r.steps);
        preview.innerHTML = `
          <div class="link-card" style="${headerVars(getHeaderColor())}">
            <div class="link-card__img">${thumb ? `<img src="${esc(thumb)}" alt="">` : ICON.asterisk}</div>
            <div class="link-card__body">
              <p class="link-card__site">buttercup</p>
              <p class="link-card__name">${esc(r.name)}</p>
              <p class="link-card__meta">${[nIng && `${nIng} ${nIng === 1 ? 'ingrediente' : 'ingredientes'}`, nStep && `${nStep} ${nStep === 1 ? 'passo' : 'passos'}`].filter(Boolean).join(' · ') || 'Receita do Buttercup'}</p>
            </div>
          </div>
          <p class="link-card__url">${esc(url.replace(/^https?:\/\//, ''))}</p>`;
        hint.textContent = 'Quem abrir vê a receita, sem precisar de conta. Mudanças que você fizer aparecem no link.';
        goBtn.textContent = label;
        goBtn.disabled = false;
        copyBtn.hidden = false;
        return;
      }
      if (!results[fmt]) {
        exportMod ||= await import('./export.js');
        let photo = r.photo || null;
        if (!photo && r.hasPhoto) photo = await db.photo(r.id).catch(() => null);
        photo ||= r.thumb || null;
        const opts = { photo, k, colors: HEADER_COLORS[getHeaderColor()].c, tone: labelTone };
        results[fmt] = fmt === 'pdf' ? await exportMod.recipePdf(r, opts) : await exportMod.recipeImage(r, opts);
      }
      const res = results[fmt];
      const previewBlob = fmt === 'pdf' ? new Blob([res.preview.jpeg], { type: 'image/jpeg' }) : res.blob;
      const url = URL.createObjectURL(previewBlob);
      urls.push(url);
      if (el.dataset.fmt !== fmt) return; // trocou de formato enquanto gerava
      preview.innerHTML = `<img src="${url}" alt="Prévia da receita${fmt === 'pdf' ? ', primeira página' : ''}" class="${fmt === 'pdf' ? 'is-page' : ''}">`;
      hint.textContent = fmt === 'pdf'
        ? `PDF · ${res.pages} ${res.pages === 1 ? 'página' : 'páginas'} A4 · ${(res.blob.size / 1e6).toFixed(1).replace('.', ',')} MB`
        : `Imagem · ${(res.blob.size / 1e6).toFixed(1).replace('.', ',')} MB · role para ver tudo`;
      goBtn.textContent = label;
      goBtn.disabled = false;
    } catch (err) {
      console.error(err);
      if (el.dataset.fmt !== fmt) return;
      preview.innerHTML = '';
      hint.textContent = fmt === 'link' ? `Não consegui criar o link. ${err.message || ''}`.trim() : 'Não consegui gerar. Tente de novo.';
      goBtn.textContent = label;
    }
  };

  el.querySelectorAll('[data-fmt]').forEach((b) => b.onclick = () => {
    fmt = b.dataset.fmt;
    el.dataset.fmt = fmt;
    el.querySelectorAll('[data-fmt]').forEach((x) => {
      x.classList.toggle('is-active', x === b);
      x.setAttribute('aria-checked', x === b);
    });
    show();
  });

  // salvar: no iPhone abre o compartilhar (Salvar imagem / Salvar em Arquivos); no computador baixa
  el.querySelector('#save-go').onclick = async () => {
    const res = results[fmt];
    if (!res) return;
    if (fmt === 'link') {
      if (navigator.share) {
        try { await navigator.share({ title: r.name, url: res.url }); return; }
        catch (err) { if (err.name === 'AbortError') return; console.error(err); }
      }
      toast(await copyText(res.url) ? 'Link copiado ✓' : 'Não consegui copiar');
      return;
    }
    const file = new File([res.blob], res.name, { type: res.blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: r.name }); return; }
      catch (err) { if (err.name === 'AbortError') return; console.error(err); }
    }
    const url = URL.createObjectURL(file);
    urls.push(url);
    const a = Object.assign(document.createElement('a'), { href: url, download: res.name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(fmt === 'pdf' ? 'PDF salvo ✓' : 'Imagem salva ✓');
  };

  el.querySelector('#save-copy').onclick = async () => {
    if (results.link) toast(await copyText(results.link.url) ? 'Link copiado ✓' : 'Não consegui copiar');
  };

  el.dataset.fmt = fmt;
  show();
}

/* ================================================================
   BOAS-VINDAS: como você quer ser chamado?
   ================================================================ */
function renderWelcome(done, editing = false) {
  document.body.dataset.page = 'welcome';
  $app.innerHTML = `
    <div class="welcome" style="${headerVars(getHeaderColor())}">
      <div class="wrap welcome__inner">
        ${editing ? `<button class="glass-btn welcome__back" id="welcome-back" aria-label="Voltar">${ICON.back}</button>` : ''}
        <span class="welcome__mark" aria-hidden="true">${ICON.asterisk}</span>
        <p class="welcome__eyebrow">${editing ? 'Trocar nome' : 'Welcome to Buttercup'}</p>
        <h1 class="welcome__title">Como você quer ser chamado?</h1>
        <form class="welcome__form" id="welcome-form" novalidate autocomplete="off">
          <label class="welcome__field">
            <input class="welcome__input" id="welcome-name" maxlength="${NAME_MAX}" placeholder="Seu nome" value="${esc(state.name || '')}"
              autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="welcome-count">
            <span class="welcome__count" id="welcome-count">0/${NAME_MAX}</span>
          </label>
          <p class="welcome__preview" aria-live="polite">Vai aparecer assim: <strong id="welcome-preview">Hi!</strong></p>
          <button class="welcome__btn" type="submit" id="welcome-go" disabled>${editing ? 'Salvar' : 'Começar'}</button>
        </form>
      </div>
    </div>`;
  window.scrollTo(0, 0);
  const input = $app.querySelector('#welcome-name');
  const go = $app.querySelector('#welcome-go');
  const sync = () => {
    const n = cleanName(input.value);
    $app.querySelector('#welcome-count').textContent = `${input.value.length}/${NAME_MAX}`;
    $app.querySelector('#welcome-preview').textContent = n ? `Hi, ${n}` : 'Hi!';
    go.disabled = !n;
  };
  input.addEventListener('input', sync);
  sync();
  if (!editing) setTimeout(() => input.focus(), 300);
  const back = $app.querySelector('#welcome-back');
  if (back) back.onclick = done;
  $app.querySelector('#welcome-form').onsubmit = async (e) => {
    e.preventDefault();
    const n = cleanName(input.value);
    if (!n) return;
    go.disabled = true;
    state.name = n;
    try { localStorage.setItem(NAME_KEY, n); } catch { /* ok */ }
    try { await auth.setName(n); } catch (err) { console.error(err); } // sem internet: fica salvo no aparelho
    done();
  };
}

/* ================================================================
   CONTA: entrar, criar conta, esqueci a senha, senha nova
   ================================================================ */
// mode: 'in' (entrar), 'up' (criar conta), 'forgot' (esqueci a senha), 'sent' (confira o e-mail)
function renderLogin(mode = 'in', { email = '', notice = '' } = {}) {
  document.body.dataset.page = 'login';
  const copy = {
    in: { sub: 'Entre para ver suas receitas', btn: 'Entrar' },
    up: { sub: 'Crie sua conta para guardar suas receitas', btn: 'Criar conta' },
    forgot: { sub: 'Digite seu e-mail e enviamos um link para criar uma senha nova', btn: 'Enviar link' },
  }[mode] || {};
  $app.innerHTML = `
    <div class="wrap login">
      <span class="circle-btn circle-btn--logo login__logo" style="${headerVars(getHeaderColor())}" aria-hidden="true">${ICON.asterisk}</span>
      <h1 class="page-title">Buttercup</h1>
      ${mode === 'sent' ? `
        <p class="login__sub">${notice}</p>
        <div class="login__form">
          <button class="btn-dark" type="button" data-mode="in">Voltar para entrar</button>
        </div>` : `
      ${mode !== 'forgot' ? `
        <div class="seg login__tabs" role="tablist" aria-label="Entrar ou criar conta">
          <button class="seg__opt ${mode === 'in' ? 'is-active' : ''}" data-mode="in" role="tab" aria-selected="${mode === 'in'}">Entrar</button>
          <button class="seg__opt ${mode === 'up' ? 'is-active' : ''}" data-mode="up" role="tab" aria-selected="${mode === 'up'}">Criar conta</button>
        </div>` : ''}
      <p class="login__sub">${copy.sub}</p>
      ${notice ? `<p class="login__notice">${notice}</p>` : ''}
      <form class="login__form" id="login" novalidate>
        <input class="input" id="email" type="email" placeholder="E-mail" autocomplete="${mode === 'up' ? 'email' : 'username'}" autocapitalize="off" inputmode="email" required value="${esc(email)}">
        ${mode !== 'forgot' ? `
          <input class="input" id="password" type="password" placeholder="${mode === 'up' ? `Crie uma senha (mín. ${PASSWORD_MIN} caracteres)` : 'Senha'}" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required minlength="${PASSWORD_MIN}">` : ''}
        ${mode === 'up' ? `<input class="input" id="password2" type="password" placeholder="Repita a senha" autocomplete="new-password" required>` : ''}
        <p class="field__error" id="login-error" role="alert"></p>
        <button class="btn-dark" type="submit" id="login-btn">${copy.btn}</button>
      </form>
      ${mode === 'in' ? '<button class="login__link" type="button" data-mode="forgot">Esqueci minha senha</button>' : ''}
      ${mode === 'forgot' ? '<button class="login__link" type="button" data-mode="in">Voltar</button>' : ''}`}
    </div>`;

  const emailOf = () => $app.querySelector('#email')?.value.trim() || email;
  $app.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => renderLogin(b.dataset.mode, { email: emailOf() }));
  const form = $app.querySelector('#login');
  if (!form) return;
  const err = $app.querySelector('#login-error');
  const fail = (msg) => { err.textContent = msg; err.style.display = 'block'; };
  (email ? $app.querySelector('#password') : $app.querySelector('#email'))?.focus({ preventScroll: true });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $app.querySelector('#login-btn');
    const mail = emailOf();
    const pass = $app.querySelector('#password')?.value || '';
    err.style.display = 'none';
    if (!validEmail(mail)) return fail('Digite um e-mail válido.');
    if (mode !== 'forgot' && !pass) return fail('Digite a senha.');
    if (mode === 'up') {
      if (pass.length < PASSWORD_MIN) return fail(`A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`);
      if (pass !== $app.querySelector('#password2').value) return fail('As senhas não são iguais.');
    }
    btn.disabled = true;
    try {
      if (mode === 'in') {
        await auth.signIn(mail, pass);
        location.reload();
      } else if (mode === 'up') {
        const { confirm } = await auth.signUp(mail, pass);
        if (!confirm) return location.reload();
        renderLogin('sent', { email: mail, notice: `Quase lá! Enviamos um link para <strong>${esc(mail)}</strong>. Abra o e-mail e toque no link para ativar sua conta.` });
      } else {
        await auth.resetPassword(mail);
        renderLogin('sent', { email: mail, notice: `Se existir uma conta com <strong>${esc(mail)}</strong>, você vai receber um link para criar uma senha nova.` });
      }
    } catch (ex) {
      console.error(ex);
      fail(authError(ex));
      btn.disabled = false;
    }
  };
}

/* ================================================================
   BAIXE O APP: convida a colocar o Buttercup na tela de início do iPhone
   ================================================================ */
const INSTALL_SKIP_KEY = 'buttercup-install-skip';
const IOS_SHARE = svg('<path d="M12 14.5V3.5M8 7.5l4-4 4 4"/><path d="M7.5 10.5H6.5a1.5 1.5 0 00-1.5 1.5v7a1.5 1.5 0 001.5 1.5h11a1.5 1.5 0 001.5-1.5v-7a1.5 1.5 0 00-1.5-1.5h-1"/>');
const IOS_ADD = svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>');
// onde está aberto (no computador de testes dá para simular com ?install=safari ou ?install=other)
function appContext() {
  const forced = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('install');
  if (forced) return forced;
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  return installContext(navigator.userAgent, standalone);
}
const installSkipped = () => { try { return localStorage.getItem(INSTALL_SKIP_KEY) === '1'; } catch { return false; } };

// celular de mentira (HTML) mostrando o app por dentro
const PHONE_RECIPES = [
  ['🍫', 'Brownie da Ju', ['Doce', 3], 'tone-3', 5],
  ['🍝', 'Macarronese', ['Almoço', 2], 'tone-1', 4],
  ['🥞', 'Panqueca fofinha', ['Café', 4], 'tone-6', 5],
  ['🥗', 'Salada de grão-de-bico', ['Leve', 0], 'tone-0', 4],
];
const phoneHTML = () => `
  <div class="lp-phone" aria-hidden="true">
    <div class="lp-phone__screen">
      <span class="lp-phone__island"></span>
      <div class="lp-phone__top">
        <span class="lp-phone__mark">${ICON.asterisk}</span>
        <p class="lp-phone__hi">Hi, Ana</p>
        <p class="lp-phone__sub">Welcome to your cookbook</p>
        <div class="lp-phone__chips"><span class="is-on">Todas</span><span>Doce</span><span>Almoço</span><span>Café</span></div>
      </div>
      <div class="lp-phone__list">
        ${PHONE_RECIPES.map(([emoji, name, [label], tone, stars]) => `
          <div class="lp-phone__card">
            <span class="lp-phone__thumb ${tone}">${emoji}</span>
            <span class="lp-phone__info"><b>${name}</b><span class="lp-phone__tag ${tone}">${label}</span><span class="lp-phone__stars">${'★'.repeat(stars)}</span></span>
          </div>`).join('')}
      </div>
      <span class="lp-phone__fab">${ICON.plus}</span>
    </div>
  </div>`;

const LP_BENEFITS = [
  {
    kicker: 'Importar', title: 'Viu no TikTok? Já é sua.',
    text: 'Cole o link de um vídeo ou de um site de receitas e o Buttercup monta tudo sozinho: ingredientes, passos e foto.',
    demo: `
      <div class="lp-demo lp-demo--import">
        <div class="lp-pill"><span class="lp-pill__dot"></span>tiktok.com/@chef/video/…</div>
        <span class="lp-arrow">${ICON.chevron}</span>
        <div class="lp-mini-card"><b>Macarronese cremosa</b><span>7 ingredientes · 4 passos</span><i class="lp-ok">${ICON.check}</i></div>
      </div>`,
  },
  {
    kicker: 'Porções', title: 'Meia receita? O dobro?',
    text: 'Um toque e todas as quantidades se ajustam, até as que aparecem no meio do modo de preparo.',
    demo: `
      <div class="lp-demo lp-demo--portion">
        <div class="lp-seg"><span>¼</span><span class="is-on">½</span><span>1×</span><span>2×</span></div>
        <p class="lp-line"><b class="lp-qty"><s>200 g</s> 100 g</b> de chocolate</p>
        <p class="lp-line"><b class="lp-qty"><s>4</s> 2</b> ovos</p>
      </div>`,
  },
  {
    kicker: 'Na cozinha', title: 'Cozinhe sem se perder.',
    text: 'Vá riscando os ingredientes e os passos enquanto cozinha. A tela fica limpa, grande e fácil de ler com a mão suja.',
    demo: `
      <div class="lp-demo lp-demo--steps">
        <p class="is-done"><span class="lp-num">1</span>Derreta a manteiga com o chocolate.</p>
        <p class="is-done"><span class="lp-num">2</span>Bata os ovos com o açúcar.</p>
        <p><span class="lp-num">3</span>Misture tudo e asse por 25 min.</p>
      </div>`,
  },
  {
    kicker: 'Diário', title: 'Lembre de cada fornada.',
    text: 'Dê estrelas, anote o que mudaria da próxima vez e veja quantas vezes você já fez cada receita.',
    demo: `
      <div class="lp-demo lp-demo--diary">
        <div class="lp-diary"><span class="lp-stars">★★★★★</span><span>Ficou perfeito! Menos açúcar da próxima.</span></div>
        <div class="lp-diary lp-diary--2"><span class="lp-stars">★★★★<i>★</i></span><span>Feita no aniversário da Bia 🎂</span></div>
      </div>`,
  },
  {
    kicker: 'Compartilhar', title: 'Manda pras amigas.',
    text: 'Envie um link bonito pelo WhatsApp, ou salve a receita como imagem ou PDF para imprimir.',
    demo: `
      <div class="lp-demo lp-demo--share">
        <div class="lp-bubble">
          <span class="lp-bubble__img">🍫</span>
          <span><b>Brownie da Ju</b><small>buttercup · 8 ingredientes</small></span>
        </div>
        <div class="lp-bubble lp-bubble--me">Faz esse, é o melhor! 😍</div>
      </div>`,
  },
];

function renderInstall(ctx, done) {
  document.body.dataset.page = 'install';
  $app.innerHTML = `
    <div class="lp" style="${headerVars(getHeaderColor())}">
      <section class="lp-hero">
        <span class="lp-blob lp-blob--1"></span><span class="lp-blob lp-blob--2"></span><span class="lp-blob lp-blob--3"></span>
        <span class="lp-mark" aria-hidden="true">${ICON.asterisk}</span>
        <h1 class="lp-title">Buttercup</h1>
        <p class="lp-lead">Do TikTok ao caderno da vó: guarde, ajuste e compartilhe num app feito para quem ama cozinhar.</p>
        <button class="lp-cta" data-install>
          <img src="/icon-192.png" alt="" width="34" height="34">
          <span><b>Baixar o app</b><small>Grátis para iPhone</small></span>
        </button>
        <div class="lp-stage">
          ${phoneHTML()}
          <span class="lp-float lp-float--a">${ICON.check} Importado do TikTok</span>
          <span class="lp-float lp-float--b">½ receita</span>
          <span class="lp-float lp-float--c">★★★★★</span>
        </div>
      </section>

      <section class="lp-strip" aria-label="Destaques">
        <span>${ICON.check} Grátis</span><span>${ICON.check} Funciona sem internet</span><span>${ICON.check} Sem anúncios</span>
      </section>

      <section class="lp-benefits">
        ${LP_BENEFITS.map((b, i) => `
          <article class="lp-benefit lp-reveal" style="--i:${i}">
            ${b.demo}
            <p class="lp-kicker">${b.kicker}</p>
            <h2 class="lp-h2">${b.title}</h2>
            <p class="lp-text">${b.text}</p>
          </article>`).join('')}
      </section>

      <section class="lp-final lp-reveal">
        <img class="lp-final__icon" src="/icon-512.png" alt="" width="96" height="96">
        <h2 class="lp-h2">Seu livro de receitas<br>cabe no bolso.</h2>
        <button class="lp-cta lp-cta--dark" data-install><span><b>Baixar o Buttercup</b><small>Leva 10 segundos</small></span></button>
        <button class="lp-skip" id="install-skip">Agora não, continuar no navegador</button>
      </section>

      <div class="lp-sticky" id="lp-sticky">
        <img src="/icon-192.png" alt="" width="40" height="40">
        <span><b>Buttercup</b><small>Seu livro de receitas</small></span>
        <button data-install>Baixar</button>
      </div>
    </div>`;

  $app.querySelectorAll('[data-install]').forEach((b) => b.onclick = () => openInstallSheet(ctx));
  $app.querySelector('#install-skip').onclick = () => {
    try { localStorage.setItem(INSTALL_SKIP_KEY, '1'); } catch { /* ok */ }
    io?.disconnect();
    done();
  };

  // aparece ao rolar: blocos de benefícios e a barra fixa com "Baixar"
  let io;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { threshold: 0.2 });
    $app.querySelectorAll('.lp-reveal').forEach((el) => io.observe(el));
    const sticky = $app.querySelector('#lp-sticky');
    const heroCta = $app.querySelector('.lp-hero .lp-cta');
    const finalCta = $app.querySelector('.lp-final');
    const vis = new Map();
    const stickyIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => vis.set(e.target, e.isIntersecting));
      sticky.classList.toggle('is-on', !vis.get(heroCta) && !vis.get(finalCta));
    });
    stickyIo.observe(heroCta);
    stickyIo.observe(finalCta);
  } else {
    $app.querySelectorAll('.lp-reveal').forEach((el) => el.classList.add('is-in'));
  }
}

// o "como instalar" só aparece depois de tocar em Baixar, numa folha curta
function openInstallSheet(ctx) {
  document.querySelector('.sheet-backdrop')?.remove();
  const el = document.createElement('div');
  el.className = 'sheet-backdrop';
  el.innerHTML = ctx === 'safari' ? `
    <div class="sheet install-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <span class="sheet__grip" aria-hidden="true"></span>
      <div class="sheet__head">
        <h2 class="sheet__title" id="sheet-title">Só dois toques</h2>
        <button class="sheet__close" id="sheet-close" aria-label="Fechar">${ICON.x}</button>
      </div>
      <ol class="install-steps">
        <li>
          <span class="install-steps__n">1</span>
          <div>
            <p>Toque em <span class="ios-chip">${IOS_SHARE}</span> na barra do Safari</p>
            <p class="install-steps__hint">Não está vendo? Toque antes em <strong>•••</strong></p>
          </div>
        </li>
        <li>
          <span class="install-steps__n">2</span>
          <div>
            <p>Escolha</p>
            <div class="ios-row"><span>Adicionar à Tela de Início</span>${IOS_ADD}</div>
          </div>
        </li>
      </ol>
      <div class="install-done">
        <img src="/icon-192.png" alt="" width="48" height="48">
        <p>Pronto! O Buttercup aparece junto com seus apps. É só abrir por lá.</p>
      </div>
    </div>` : `
    <div class="sheet install-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <span class="sheet__grip" aria-hidden="true"></span>
      <div class="sheet__head">
        <h2 class="sheet__title" id="sheet-title">Abra no Safari</h2>
        <button class="sheet__close" id="sheet-close" aria-label="Fechar">${ICON.x}</button>
      </div>
      <p class="install-sheet__text">O Buttercup é instalado pelo Safari. Copie o link, abra o Safari e cole na barra de endereço.</p>
      <button class="btn-dark sheet__go" id="install-copy">${ICON.copy}<span>Copiar link</span></button>
      <p class="install-steps__hint install-sheet__alt">Dentro do Instagram ou do TikTok, também dá para tocar em <strong>•••</strong> e em <strong>Abrir no navegador</strong>.</p>
    </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-open'));
  const close = () => { el.classList.remove('is-open'); setTimeout(() => el.remove(), 250); };
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelector('#sheet-close').onclick = close;
  const copy = el.querySelector('#install-copy');
  if (copy) copy.onclick = async () => toast(await copyText(location.origin + '/') ? 'Link copiado ✓' : 'Não consegui copiar');
}

// link do e-mail abriu no Safari (fora do app): conta confirmada / senha nova → volte para o app
function renderBackToApp(kind, ctx) {
  return new Promise((resolve) => {
    document.body.dataset.page = 'install';
    const title = kind === 'recovery' ? 'Senha salva!' : 'Conta confirmada!';
    $app.innerHTML = `
      <div class="install install--back" style="${headerVars(getHeaderColor())}">
        <div class="install__hero">
          <span class="install__check">${ICON.check}</span>
          <h1 class="install__name">${title}</h1>
          <p class="install__tag">Agora abra o Buttercup pela tela de início do seu iPhone e entre com seu e-mail${kind === 'recovery' ? ' e a senha nova' : ''}.</p>
          <img class="install__icon install__icon--small" src="/icon-192.png" alt="" width="72" height="72">
        </div>
        <button class="install__skip" id="back-install">Ainda não tenho o app</button>
        <button class="install__skip" id="back-here">Continuar no navegador</button>
      </div>`;
    $app.querySelector('#back-install').onclick = () => openInstallSheet(ctx);
    $app.querySelector('#back-here').onclick = () => resolve();
  });
}

// depois de tocar no link "senha nova" do e-mail
function renderNewPassword() {
  return new Promise((resolve) => {
    document.body.dataset.page = 'login';
    $app.innerHTML = `
      <div class="wrap login">
        <span class="circle-btn circle-btn--logo login__logo" style="${headerVars(getHeaderColor())}" aria-hidden="true">${ICON.asterisk}</span>
        <h1 class="page-title">Senha nova</h1>
        <p class="login__sub">Escolha a senha que você vai usar para entrar</p>
        <form class="login__form" id="newpass" novalidate>
          <input class="input" id="password" type="password" placeholder="Senha nova (mín. ${PASSWORD_MIN} caracteres)" autocomplete="new-password" required>
          <input class="input" id="password2" type="password" placeholder="Repita a senha" autocomplete="new-password" required>
          <p class="field__error" id="login-error" role="alert"></p>
          <button class="btn-dark" type="submit" id="login-btn">Salvar senha</button>
        </form>
      </div>`;
    const err = $app.querySelector('#login-error');
    $app.querySelector('#password').focus({ preventScroll: true });
    $app.querySelector('#newpass').onsubmit = async (e) => {
      e.preventDefault();
      const pass = $app.querySelector('#password').value;
      const fail = (msg) => { err.textContent = msg; err.style.display = 'block'; };
      err.style.display = 'none';
      if (pass.length < PASSWORD_MIN) return fail(`A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`);
      if (pass !== $app.querySelector('#password2').value) return fail('As senhas não são iguais.');
      const btn = $app.querySelector('#login-btn');
      btn.disabled = true;
      try {
        await auth.updatePassword(pass);
        toast('Senha salva ✓');
        resolve();
      } catch (ex) {
        console.error(ex);
        fail(authError(ex));
        btn.disabled = false;
      }
    };
  });
}

async function start() {
  requestPersistence();

  if (cloud) {
    // voltou de um link do e-mail (confirmar conta ou criar senha nova)
    let link = null;
    try { link = await auth.fromEmailLink(location.hash); } catch (err) { console.error(err); }
    if (link) history.replaceState(null, '', location.pathname + '#/');
    if (link?.error) {
      return renderLogin('in', { notice: /expired|invalid|denied/i.test(link.error)
        ? 'Esse link venceu ou já foi usado. Peça outro.' : 'Não consegui abrir o link do e-mail. Tente de novo.' });
    }
    const ctx = appContext();
    const iphoneBrowser = ctx === 'safari' || ctx === 'other';
    if (link?.type === 'recovery') await renderNewPassword();
    if (link && iphoneBrowser) await renderBackToApp(link.type, ctx);
    else if (link && link.type !== 'recovery') toast('Conta confirmada ✓');

    let session = null;
    try { session = await auth.session(); } catch (err) { console.error(err); }
    // no iPhone, pelo navegador: primeiro convida a baixar o app (o login do Safari não vale no app)
    if (!session && iphoneBrowser && !link && !installSkipped()) {
      return renderInstall(ctx, () => renderLogin());
    }
    if (!session) return renderLogin();
    state.user = session.user?.email || '';
    state.name = cleanName(session.user?.user_metadata?.name);
    const metaBooks = session.user?.user_metadata?.books;
    if (metaBooks?.list) { try { localStorage.setItem(BOOKS_KEY, JSON.stringify({ list: metaBooks.list })); } catch { /* ok */ } }
  }
  state.name ||= cleanName(localName());
  // primeira vez: pergunta o nome antes de mostrar as receitas
  if (!state.name) { await new Promise((resolve) => renderWelcome(resolve)); if (location.hash !== '#/') history.replaceState(null, '', '#/'); }

  // 1) mostra na hora o que já está no aparelho
  try { state.recipes = await db.cached(); } catch (err) { console.error(err); }
  window.addEventListener('hashchange', route);
  route();

  // 2) atualiza com a nuvem (sem atrapalhar quem está no formulário)
  if (cloud) {
    try {
      state.recipes = await db.sync();
      const onForm = /^#\/(nova|editar)/.test(location.hash);
      if (!onForm) { const y = window.scrollY; route(); window.scrollTo(0, y); }
      fixThumbs();
    } catch (err) {
      console.error(err);
      toast('Sem conexão — mostrando o que está salvo no aparelho');
    }
  }
}

// Receitas salvas pelo Atalho do iPhone podem chegar sem miniatura: o app gera e salva.
async function fixThumbs() {
  for (const r of state.recipes.filter((x) => x.hasPhoto && !x.thumb)) {
    try {
      const photo = await db.photo(r.id);
      if (!photo) continue;
      const img = await loadImage(await (await fetch(photo)).blob());
      r.photo = photo;
      r.thumb = resize(img, 280, 0.8);
      await db.put(r);
      if (!location.hash || location.hash === '#/') drawList();
    } catch (err) { console.error(err); }
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

start();
