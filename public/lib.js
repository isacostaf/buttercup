// Funções puras do app (sem tela, sem armazenamento): usadas pelo app.js e pelos testes.

/* ---------- texto ---------- */
export const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// sem acentos e em minúsculas, para a busca ("Pão" acha "pao")
export const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });

/* ---------- cores automáticas ---------- */
export function hash(text) {
  let h = 2166136261; // FNV-1a
  for (const ch of text.toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
export const hue = (text) => hash(text) % 6; // 6 cores pastel no CSS (.tone-0 … .tone-5)
// cor da label: a escolhida (mapa "label em minúsculas" → tom) ou a automática pelo nome
export const toneFor = (label, colors = {}) => colors[label.toLowerCase()] ?? hue(label);

/* ---------- fonte: endereços de site viram links ---------- */
const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"']+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|com\.br|br|net|org|io|app|blog|co|info|me|tv)(?:\/[^\s<>"']*)?)/gi;
export function linkifyText(text, icon = '') {
  let out = '', last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const raw = m[0].replace(/[.,;:!?)\]]+$/, '');
    const href = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
    let shown = raw;
    try { const u = new URL(href); shown = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? '/…' : ''); } catch { continue; }
    out += esc(text.slice(last, m.index));
    out += `<a class="source__link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(shown)}${icon}</a>`;
    last = m.index + raw.length;
  }
  return out + esc(text.slice(last));
}

/* ---------- seções ("Massa", "Recheio"…): itens da lista que começam com "# " ---------- */
export const SECTION = '# ';
export const isSection = (t) => typeof t === 'string' && (t.startsWith(SECTION) || /^— .+ —$/.test(t));
export const sectionName = (t) => t.startsWith(SECTION) ? t.slice(SECTION.length).trim() : t.replace(/^— | —$/g, '').trim();
export const countItems = (arr) => arr.filter((t) => !isSection(t)).length;

/* ---------- diário ---------- */
export const madeCount = (r) => (r.diary || []).length;
export const avgStars = (r) => {
  const d = r.diary || [];
  return d.length ? d.reduce((a, e) => a + e.stars, 0) / d.length : 0;
};

/* ---------- porções: multiplica as quantidades dos ingredientes ---------- */
export const PORTIONS = [
  { v: 0.25, label: '¼' }, { v: 1 / 3, label: '⅓' }, { v: 0.5, label: '½' },
  { v: 1, label: '1×' }, { v: 2, label: '2×' }, { v: 3, label: '3×' },
];
const UNI = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const FRACS = [[0, ''], [0.125, '⅛'], [1 / 6, '⅙'], [0.25, '¼'], [0.375, '⅜'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
// "1 1/2", "1½", "1/2", "½", "1,5", "0.5", "3"
const QTY = /(\d+\s+\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛]|\d+\/\d+|[¼½¾⅓⅔⅛]|\d+(?:[.,]\d+)?)/g;

export function parseQty(t) {
  t = t.trim();
  let m;
  if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
  if ((m = t.match(/^(\d+)\s*([¼½¾⅓⅔⅛])$/))) return +m[1] + UNI[m[2]];
  if ((m = t.match(/^(\d+)\/(\d+)$/))) return m[2] === '0' ? NaN : m[1] / m[2];
  if (UNI[t] != null) return UNI[t];
  return parseFloat(t.replace(',', '.'));
}

export function formatQty(v) {
  if (v >= 20) return String(Math.round(v));
  if (v >= 10) return String(Math.round(v * 10) / 10).replace('.', ',');
  const whole = Math.floor(v);
  const frac = v - whole;
  let best = FRACS[0];
  for (const f of FRACS) if (Math.abs(frac - f[0]) < Math.abs(frac - best[0])) best = f;
  if (Math.abs(frac - best[0]) <= 0.04) {
    const w = whole + (best[0] === 1 ? 1 : 0);
    if (!best[1]) return String(w);
    return w ? `${w}${best[1]}` : best[1];
  }
  return String(Math.round(v * 100) / 100).replace('.', ',');
}

// devolve HTML do ingrediente com as quantidades multiplicadas (destacadas)
// quantidades sempre em negrito (com a unidade colada: "85g", "100 ml");
// texto entre parênteses fica mais discreto
const UNIT = /^\s?(?:kg|g|mg|ml|l|cl|oz|lb)\b/i;
export function scaleText(text, k) {
  let out = '', last = 0;
  for (const m of text.matchAll(QTY)) {
    const v = parseQty(m[0]);
    if (!Number.isFinite(v)) continue;
    const unit = text.slice(m.index + m[0].length).match(UNIT)?.[0] || '';
    out += esc(text.slice(last, m.index));
    out += `<b class="qty${k !== 1 ? ' qty--scaled' : ''}">${k === 1 ? esc(m[0]) : formatQty(v * k)}${esc(unit)}</b>`;
    last = m.index + m[0].length + unit.length;
  }
  out += esc(text.slice(last));
  return out.replace(/\(([^()]*)\)/g, '<span class="aside">($1)</span>');
}

/* ---------- nome da saudação ("Hi, …") ---------- */
export const NAME_MAX = 12; // limite para não quebrar o título
export const cleanName = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
// nomes mais compridos ganham um título um pouco menor
export const nameSize = (n) => (n.length > 9 ? 'is-xlong' : n.length > 6 ? 'is-long' : '');

/* ---------- lista da tela inicial: filtro + busca, em ordem alfabética ---------- */
// filter: null (todas), '__fav' (favoritas) ou o nome de uma label
export function filterRecipes(recipes, { filter = null, query = '' } = {}) {
  const q = norm(query.trim());
  return recipes
    .filter((r) => !filter || (filter === '__fav' ? r.favorite : r.labels.some((l) => l.toLowerCase() === filter.toLowerCase())))
    .filter((r) => !q || norm([r.name, ...r.labels, ...r.ingredients].join(' ')).includes(q))
    .sort(byName);
}
