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

// Quantidades de um texto, já multiplicadas pela porção (k).
// Ingredientes: todo número é quantidade ("3 ovos", "200g", "1 1/2 xícara").
// Modo de preparo (steps: true): só número seguido de medida ("100ml de leite", "2 xícaras",
// "os 3 ovos", "2 a 3 colheres") — tempo, temperatura e tamanho de forma ficam como estão.
const UNIT = /^\s?(?:kg|g|mg|ml|l|cl|oz|lb)(?![\p{L}\d])/iu;
const MEASURE = new RegExp('^\\s?(?:' + [
  'kg', 'g', 'mg', 'ml', 'l', 'cl', 'oz', 'lb', 'gramas?', 'quilos?', 'litros?', 'mililitros?',
  'x[íi]c(?:aras?|\\.)?', 'colher(?:es|zinhas?)?', 'col\\.', 'cs', 'cc', 'copos?', 'canecas?', 'latas?', 'caixas?', 'caixinhas?',
  'pacotes?', 'potes?', 'tabletes?', 'barras?', 'ovos?', 'gemas?', 'claras?', 'dentes?', 'pitadas?', 'fatias?',
  'unidades?', 'punhados?', 'ramos?', 'folhas?', 'cups?', 'tbsp', 'tsp', 'cubos?', 'saquinhos?', 'envelopes?', 'sach[êe]s?',
].join('|') + ')(?![\\p{L}\\d])', 'iu');
const RANGE = /^\s*(?:a|-|–|ou)\s*/i;

// "2 xícaras" pela metade → "1 xícara"; "1 colher" em dobro → "2 colheres"
const SHORT_UNIT = /^(?:kg|g|mg|ml|l|cl|oz|lb|cs|cc|tbsp|tsp|cups?)$/i;
function agree(unit, v) {
  const m = unit.match(/^(\s?)(\p{L}+)$/u);
  if (!m || SHORT_UNIT.test(m[2])) return unit;
  let w = m[2];
  const plural = /s$/i.test(w);
  if (v < 2 && plural) w = /res$/i.test(w) ? w.slice(0, -2) : w.slice(0, -1);
  else if (v >= 2 && !plural) w += /r$/i.test(w) ? 'es' : 's';
  return m[1] + w;
}

function quantities(text, k = 1, { steps = false } = {}) {
  const found = [];
  const all = [...text.matchAll(QTY)];
  all.forEach((m, i) => {
    const v = parseQty(m[0]);
    if (!Number.isFinite(v)) return;
    const end = m.index + m[0].length;
    const after = text.slice(end);
    let unit = (steps ? after.match(MEASURE) : after.match(UNIT))?.[0] || '';
    if (steps && !unit) {
      // "2 a 3 colheres": o primeiro número da faixa também é medida
      const next = all[i + 1];
      const gap = next && text.slice(end, next.index);
      if (!gap || !RANGE.test(gap) || gap.replace(RANGE, '') !== '' ||
          !MEASURE.test(text.slice(next.index + next[0].length))) return;
    }
    const nv = parseQty(formatQty(v * k));
    const shown = k === 1 ? unit : agree(unit, nv);
    found.push({ index: m.index, end: end + unit.length, t: (k === 1 ? m[0] : formatQty(v * k)) + shown });
    // ingrediente: a medida por extenso fica fora do negrito, mas acompanha o plural ("1 xícara")
    const word = !steps && !unit && k !== 1 && after.match(MEASURE)?.[0];
    if (word && agree(word, nv) !== word) found.push({ index: end, end: end + word.length, t: agree(word, nv), plain: true });
  });
  return found;
}

// devolve HTML com as quantidades multiplicadas, sempre em negrito
// (com a unidade colada: "85g", "100 ml"); texto entre parênteses fica mais discreto
export function scaleText(text, k, opts) {
  let out = '', last = 0;
  for (const q of quantities(text, k, opts)) {
    out += esc(text.slice(last, q.index));
    out += q.plain ? esc(q.t) : `<b class="qty${k !== 1 ? ' qty--scaled' : ''}">${esc(q.t)}</b>`;
    last = q.end;
  }
  out += esc(text.slice(last));
  return out.replace(/\(([^()]*)\)/g, '<span class="aside">($1)</span>');
}

// passo do modo de preparo: mesmas regras, mas só para números que são medidas
export const scaleStep = (text, k) => scaleText(text, k, { steps: true });

// "½ da receita", "2× a receita"
export const portionLabel = (k) => k < 1
  ? `${PORTIONS.find((p) => Math.abs(p.v - k) < 1e-9)?.label || formatQty(k)} da receita`
  : `${formatQty(k)}× a receita`;

// aviso no fim do passo quando alguma medida dele foi recalculada pela porção ('' se nada mudou)
export const stepNote = (text, k) =>
  k !== 1 && quantities(text, k, { steps: true }).length
    ? `Atenção: quantidade ajustada para ${portionLabel(k)}. Confira antes de usar.`
    : '';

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
export function qtySegments(text, k = 1, opts) {
  const out = [];
  let last = 0;
  const pushPlain = (s) => { if (s) out.push({ t: s }); };
  for (const q of quantities(text, k, opts)) {
    pushPlain(text.slice(last, q.index));
    if (q.plain) pushPlain(q.t); else out.push({ t: q.t, b: true });
    last = q.end;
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

/* ---------- conta (entrar / criar conta) ---------- */
export const PASSWORD_MIN = 6;
export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

// mensagens do Supabase em português
export function authError(ex) {
  const m = ex?.message || '';
  if (/invalid login|invalid credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail primeiro: abra o link que enviamos.';
  if (/already registered|already exists/i.test(m)) return 'Já existe uma conta com esse e-mail. Toque em Entrar.';
  if (/signups? not allowed|signup is disabled/i.test(m)) return 'Novos cadastros estão desligados no momento.';
  if (/same.*password|different from the old/i.test(m)) return 'A senha nova precisa ser diferente da antiga.';
  if (/password.*(at least|characters)|weak/i.test(m)) return `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`;
  if (/rate limit|too many|security purposes/i.test(m)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Esse e-mail não parece certo.';
  return 'Não consegui agora. Verifique a internet e tente de novo.';
}

// link do e-mail do Supabase: "#access_token=…&refresh_token=…&type=recovery" ou "#error=…&error_code=otp_expired"
// devolve { access_token, refresh_token, type } | { error } | null
export function parseEmailLink(hash) {
  const p = new URLSearchParams(String(hash || '').replace(/^#\/?/, ''));
  if (p.get('error_code') || p.get('error')) return { error: p.get('error_code') || p.get('error') };
  if (!p.get('access_token') || !p.get('refresh_token')) return null;
  return { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), type: p.get('type') || 'signup' };
}

/* ---------- instalar na tela de início ---------- */
// Onde o app está aberto:
// 'app'    → já instalado (aberto pelo ícone da tela de início)
// 'safari' → Safari do iPhone/iPad: dá para instalar
// 'other'  → outro navegador no iPhone (Chrome, app do Instagram/TikTok…): precisa abrir no Safari
// 'desktop'→ computador ou Android: segue direto
export function installContext(ua = '', standalone = false) {
  if (standalone) return 'app';
  const ios = /iPhone|iPod/.test(ua) || (/iPad/.test(ua)) || (/Macintosh/.test(ua) && /Mobile\//.test(ua));
  if (!ios) return 'desktop';
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\//.test(ua);
  const inApp = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|Snapchat|Pinterest|LinkedInApp|Twitter/i.test(ua);
  const safari = /Safari\//.test(ua) && /Version\//.test(ua);
  return safari && !otherBrowser && !inApp ? 'safari' : 'other';
}

/* ---------- estante: cada label vira um livro ---------- */
export const FAV_BOOK = '__fav';
export const LOOSE_BOOK = '__loose';

// livros da estante: um por label (sem diferenciar maiúsculas), mais os criados vazios,
// "Favoritas" no começo (se houver) e "Sem livro" no fim (receitas sem label).
// books: nomes de livros criados à mão (podem estar vazios)
export function buildShelf(recipes, books = []) {
  const map = new Map();
  const add = (name) => {
    const key = String(name).trim().toLowerCase();
    if (!key) return null;
    if (!map.has(key)) map.set(key, { name: String(name).trim(), recipes: [] });
    return map.get(key);
  };
  for (const r of recipes) for (const l of r.labels || []) add(l)?.recipes.push(r);
  for (const b of books) add(b); // depois: o nome escrito nas receitas vale mais
  const shelf = [...map.values()]
    .map((b) => ({ ...b, recipes: [...new Set(b.recipes)].sort(byName) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const favs = recipes.filter((r) => r.favorite).sort(byName);
  const loose = recipes.filter((r) => !(r.labels || []).length).sort(byName);
  return [
    ...(favs.length ? [{ name: 'Favoritas', key: FAV_BOOK, recipes: favs }] : []),
    ...shelf.map((b) => ({ ...b, key: b.name.toLowerCase() })),
    ...(loose.length ? [{ name: 'Sem livro', key: LOOSE_BOOK, recipes: loose }] : []),
  ];
}
