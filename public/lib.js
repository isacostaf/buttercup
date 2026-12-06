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

/* ---------- salvar como imagem / PDF ---------- */
// cores das labels (iguais às .tone-0 … .tone-7 do CSS): [fundo, texto]
export const TONE_COLORS = [
  ['#E6F2C9', '#5E7D1C'], ['#FDE7D3', '#C4783A'], ['#DDF3EF', '#3C8D80'], ['#FCE3E6', '#C04F63'],
  ['#E4EBFB', '#4865AE'], ['#EEE5FA', '#7653B5'], ['#FFF1C2', '#9A6A00'], ['#ECECEF', '#5F6070'],
];

// ingrediente em pedaços para desenhar: quantidade em negrito (b) e parênteses discretos (a)
// "2 xícaras (240ml)" com ½ → [{t:'1',b:true},{t:' xícaras '},{t:'(',a:true},{t:'120ml',b:true,a:true},{t:')',a:true}]
export function qtySegments(text, k = 1) {
  const out = [];
  let last = 0;
  const pushPlain = (s) => { if (s) out.push({ t: s }); };
  for (const m of text.matchAll(QTY)) {
    const v = parseQty(m[0]);
    if (!Number.isFinite(v)) continue;
    const unit = text.slice(m.index + m[0].length).match(UNIT)?.[0] || '';
    pushPlain(text.slice(last, m.index));
    out.push({ t: (k === 1 ? m[0] : formatQty(v * k)) + unit, b: true });
    last = m.index + m[0].length + unit.length;
  }
  pushPlain(text.slice(last));
  // marca o que está entre parênteses (quebrando os pedaços nos parênteses)
  const res = [];
  let depth = 0;
  for (const seg of out) {
    for (const part of seg.t.split(/(?=[()])|(?<=[()])/)) {
      if (part === '(') depth++;
      const a = depth > 0;
      if (part === ')') depth = Math.max(0, depth - 1);
      const prev = res[res.length - 1];
      if (prev && !!prev.b === !!seg.b && prev.a === a) prev.t += part;
      else res.push({ t: part, ...(seg.b ? { b: true } : {}), a });
    }
  }
  return res.map(({ a, ...s }) => (a ? { ...s, a: true } : s));
}

// nome do arquivo: "Bolo de Cenoura da Vó!" → "bolo-de-cenoura-da-vo"
export const slugify = (s) =>
  norm(String(s || '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'receita';

// Monta um PDF com uma imagem JPEG por página (largura A4, altura proporcional à imagem).
// pages: [{ jpeg: Uint8Array, width, height }] em pixels → Uint8Array com o PDF.
export function buildPdf(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const obj = (n, ...parts) => { offsets[n] = len; push(`${n} 0 obj\n`); parts.forEach(push); push('\nendobj\n'); };
  const PW = 595.28; // A4 em pontos
  const fmt = (v) => (Math.round(v * 100) / 100).toString();

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])); // marca de arquivo binário
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  pages.forEach((p, i) => {
    const page = 3 + i * 3, content = page + 1, image = page + 2;
    const PH = PW * (p.height / p.width);
    const draw = `q ${fmt(PW)} 0 0 ${fmt(PH)} 0 0 cm /Im0 Do Q`;
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(PW)} ${fmt(PH)}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);
    obj(content, `<< /Length ${enc.encode(draw).length} >>\nstream\n${draw}\nendstream`);
    obj(image,
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      p.jpeg, '\nendstream');
  });
  const count = 3 + pages.length * 3;
  const xref = len;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/* ---------- cores do topo (escolhidas em "Trocar cor") ---------- */
// Cada cor: 3 tons do degradê de cima para baixo + 2 tons de brilho.
export const HEADER_COLORS = {
  azul:     { name: 'Azul',     c: ['#9DAECB', '#AEBDD7', '#C3CDE0', '#B9C6DE', '#C9D3E6'] },
  rosa:     { name: 'Rosa',     c: ['#D29CAB', '#DDB0BC', '#E9C9D1', '#E6BAC6', '#EFD1D8'] },
  pessego:  { name: 'Pêssego',  c: ['#D99C78', '#E3B193', '#EDC8B2', '#E9BC9B', '#F1D3BF'] },
  salvia:   { name: 'Sálvia',   c: ['#8FAA93', '#A5BEA8', '#BFD1C1', '#B1C7B4', '#C9D9CA'] },
  lavanda:  { name: 'Lavanda',  c: ['#A698C9', '#B7ACD5', '#CDC5E2', '#C1B7DC', '#D5CEE7'] },
  caramelo: { name: 'Caramelo', c: ['#B48D69', '#C3A182', '#D5BBA2', '#CBA889', '#DCC5AF'] },
  grafite:  { name: 'Grafite',  c: ['#7B8291', '#9399A6', '#B2B7C1', '#A1A7B3', '#BFC3CB'] },
};
