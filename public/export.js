// Salvar receita: desenha a receita numa folha bonita (canvas) e gera uma imagem ou um PDF.
// A folha usa a cor escolhida para o topo, a foto, o nome em League Spartan, as labels coloridas,
// quantidades em negrito e passos numerados.
import { isSection, sectionName, countItems, qtySegments, stepNote, TONE_COLORS, PORTIONS, buildPdf, slugify } from './lib.js';

const W = 1240;          // largura da folha (A4 a 150 dpi)
const PAGE_H = 1754;     // altura de uma página A4
const M = 104;           // margem
const FOOT = 150;        // espaço do rodapé
const MAX_AREA = 16_000_000; // limite de pixels de um canvas no iPhone
const INK = '#23252B', SOFT = '#7C7F8A', NOTE = '#B4B6BD', FAINT = '#A9ABB3', LINE = '#ECECEF', BG = '#FFFFFF';
const TITLE_FONT = '"League Spartan", Urbanist, sans-serif';
const BODY_FONT = 'Urbanist, -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const font = (weight, size, family = BODY_FONT, italic = false) => `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;

/* ---------- cores ---------- */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const [x, y] = [hex(a), hex(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

/* ---------- desenho ---------- */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function asterisk(ctx, cx, cy, size, color, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  const r = size / 2;
  for (const deg of [0, 45, 90, 135]) {
    const a = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}

// foto cortada para preencher o retângulo (como object-fit: cover)
function drawCover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}

// quebra texto com pedaços em negrito/discretos em linhas que cabem em maxW
function wrap(ctx, segs, maxW, size, weight = 400, family = BODY_FONT) {
  const tokens = [];
  for (const s of segs) {
    for (const part of s.t.split(/(\s+)/)) if (part) tokens.push({ ...s, t: part, space: /^\s+$/.test(part) });
  }
  const fontOf = (t) => font(t.b ? 700 : t.i ? 400 : weight, size, family, t.i);
  const lines = [];
  let line = [], w = 0, pendingSpace = 0;
  const flush = () => { lines.push(line); line = []; w = 0; pendingSpace = 0; };
  for (const tok of tokens) {
    if (tok.t.includes('\n')) { flush(); continue; }
    ctx.font = fontOf(tok);
    if (tok.space) { if (line.length) pendingSpace = ctx.measureText(' ').width; continue; }
    let ww = ctx.measureText(tok.t).width;
    if (line.length && w + pendingSpace + ww > maxW) flush();
    // palavra maior que a linha (ex.: link comprido): quebra por letras
    let t = tok.t;
    while (!line.length && ww > maxW && t.length > 1) {
      let n = t.length;
      while (n > 1 && ctx.measureText(t.slice(0, n)).width > maxW) n--;
      line.push({ ...tok, t: t.slice(0, n), x: 0 });
      flush();
      t = t.slice(n);
      ww = ctx.measureText(t).width;
    }
    const x = w + (line.length ? pendingSpace : 0);
    line.push({ ...tok, t, x });
    w = x + ww;
    pendingSpace = 0;
  }
  if (line.length || !lines.length) lines.push(line);
  return lines;
}

function drawLines(ctx, lines, x, y, size, lineH, { weight = 400, color = INK, soft = SOFT } = {}) {
  ctx.textBaseline = 'alphabetic';
  lines.forEach((line, i) => {
    for (const tok of line) {
      ctx.font = font(tok.b ? 700 : tok.i ? 400 : weight, size, BODY_FONT, tok.i);
      ctx.fillStyle = tok.i ? NOTE : tok.a ? soft : color;
      ctx.fillText(tok.t, x + tok.x, y + i * lineH + size * 0.92);
    }
  });
}

/* ---------- a folha: lista de blocos {h, draw(ctx, y), keep} ---------- */
function blocks(ctx, r, o) {
  const [h1, h2, h3, h4, h5] = o.colors;
  const accent = mix(h1, '#1F2433', 0.42);
  const out = [];
  const CW = W - 2 * M;

  // topo: degradê da cor do app + marca + foto
  const photoH = o.photo ? Math.round(CW * (o.pdf ? 0.46 : 0.62)) : 0; // no PDF a foto é menor (sobra espaço na página)
  const headH = o.photo ? 150 + photoH + 64 : 250;
  out.push({
    h: headH,
    draw(ctx, y) {
      const bandH = o.photo ? 150 + photoH * 0.55 : 250;
      const g = ctx.createLinearGradient(0, y, 0, y + bandH);
      g.addColorStop(0, h1); g.addColorStop(0.45, h2); g.addColorStop(0.8, h3); g.addColorStop(1, BG);
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, bandH);
      const rg = ctx.createRadialGradient(W * 0.12, y, 0, W * 0.12, y, W * 0.7);
      rg.addColorStop(0, h4 + 'cc'); rg.addColorStop(1, h4 + '00');
      ctx.fillStyle = rg;
      ctx.fillRect(0, y, W, bandH * 0.9);
      // marca
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,.7)'; ctx.shadowBlur = 18;
      asterisk(ctx, M + 26, y + 74, 52, '#fff', 7);
      ctx.restore();
      ctx.font = font(700, 40, TITLE_FONT);
      ctx.fillStyle = '#fff';
      ctx.fillText('Buttercup', M + 74, y + 88);
      if (o.photo) {
        const py = y + 150;
        ctx.save();
        ctx.shadowColor = 'rgba(35, 45, 75, .22)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
        roundRect(ctx, M, py, CW, photoH, 46);
        ctx.fillStyle = h5;
        ctx.fill();
        ctx.restore();
        ctx.save();
        roundRect(ctx, M, py, CW, photoH, 46);
        ctx.clip();
        drawCover(ctx, o.photo, M, py, CW, photoH);
        ctx.restore();
      }
    },
  });

  // nome
  ctx.font = font(700, 84, TITLE_FONT);
  const titleLines = wrap(ctx, [{ t: r.name }], CW, 84, 700, TITLE_FONT);
  out.push({
    h: titleLines.length * 90 + 18,
    draw(ctx, y) {
      titleLines.forEach((line, i) => {
        ctx.font = font(700, 84, TITLE_FONT);
        ctx.fillStyle = INK;
        ctx.fillText(line.map((t) => t.t).join(' ').replace(/\s+/g, ' '), M, y + i * 90 + 76);
      });
    },
  });

  // labels
  if (r.labels.length) {
    ctx.font = font(600, 28);
    const pills = [];
    let x = 0, row = 0;
    for (const l of r.labels) {
      const w = ctx.measureText(l).width + 44;
      if (x && x + w > CW) { x = 0; row++; }
      pills.push({ l, x, row, w, tone: TONE_COLORS[o.tone(l)] || TONE_COLORS[0] });
      x += w + 12;
    }
    out.push({
      h: (row + 1) * 64 + 14,
      draw(ctx, y) {
        ctx.font = font(600, 28);
        for (const p of pills) {
          roundRect(ctx, M + p.x, y + p.row * 64 + 6, p.w, 52, 26);
          ctx.fillStyle = p.tone[0]; ctx.fill();
          ctx.fillStyle = p.tone[1];
          ctx.fillText(p.l, M + p.x + 22, y + p.row * 64 + 42);
        }
      },
    });
  }

  // resumo
  const nIng = countItems(r.ingredients), nStep = countItems(r.steps);
  const meta = [
    nIng && `${nIng} ${nIng === 1 ? 'ingrediente' : 'ingredientes'}`,
    nStep && `${nStep} ${nStep === 1 ? 'passo' : 'passos'}`,
    o.k !== 1 && `${PORTIONS.find((p) => Math.abs(p.v - o.k) < 1e-9)?.label || `${o.k}×`} da receita`,
  ].filter(Boolean).join('   ·   ');
  if (meta) {
    out.push({
      h: 66,
      draw(ctx, y) { ctx.font = font(500, 30); ctx.fillStyle = SOFT; ctx.fillText(meta, M, y + 44); },
    });
  }

  const heading = (text) => ({
    h: 118, keep: true,
    draw(ctx, y) {
      ctx.font = font(700, 48, TITLE_FONT);
      ctx.fillStyle = INK;
      ctx.fillText(text, M, y + 92);
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = LINE;
      ctx.fillRect(M + tw + 28, y + 76, CW - tw - 28, 3);
    },
  });
  const subheading = (text) => ({
    h: 72, keep: true,
    draw(ctx, y) {
      ctx.font = font(700, 30);
      ctx.fillStyle = accent;
      ctx.fillText(text.toUpperCase(), M, y + 52);
    },
  });

  // ingredientes
  if (nIng) {
    out.push(heading('Ingredientes'));
    for (const t of r.ingredients) {
      if (isSection(t)) { out.push(subheading(sectionName(t))); continue; }
      const lines = wrap(ctx, qtySegments(t, o.k), CW - 48, 34);
      out.push({
        h: lines.length * 48 + 16,
        draw(ctx, y) {
          ctx.beginPath(); ctx.arc(M + 10, y + 26, 8, 0, Math.PI * 2);
          ctx.fillStyle = h1; ctx.fill();
          drawLines(ctx, lines, M + 48, y, 34, 48);
        },
      });
    }
  }

  // modo de preparo
  if (nStep) {
    out.push(heading('Modo de preparo'));
    let n = 0;
    for (const t of r.steps) {
      if (isSection(t)) { out.push(subheading(sectionName(t))); continue; }
      const num = ++n;
      const note = stepNote(t, o.k);
      const lines = wrap(ctx, [...qtySegments(t, o.k, { steps: true }), ...(note ? [{ t: '\n' }, { t: note, i: true }] : [])], CW - 84, 34);
      out.push({
        h: Math.max(60, lines.length * 50) + 26,
        draw(ctx, y) {
          ctx.beginPath(); ctx.arc(M + 28, y + 28, 28, 0, Math.PI * 2);
          ctx.fillStyle = accent; ctx.fill();
          ctx.font = font(700, 28); ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
          ctx.fillText(String(num), M + 28, y + 38);
          ctx.textAlign = 'left';
          drawLines(ctx, lines, M + 84, y + 2, 34, 50);
        },
      });
    }
  }

  // observações
  if (r.notes?.trim()) {
    out.push(heading('Observações'));
    const lines = wrap(ctx, [{ t: r.notes.trim().replace(/\n/g, ' \n ') }], CW - 80, 32);
    const boxH = lines.length * 46 + 64;
    out.push({
      h: boxH + 16,
      draw(ctx, y) {
        roundRect(ctx, M, y, CW, boxH, 32);
        ctx.fillStyle = mix(h5, '#FFFFFF', 0.55); ctx.fill();
        drawLines(ctx, lines, M + 40, y + 32, 32, 46);
      },
    });
  }

  // fonte
  if (r.source?.trim()) {
    const lines = wrap(ctx, [{ t: 'Fonte: ', b: true }, { t: r.source.trim(), a: true }], CW, 28);
    out.push({
      h: lines.length * 40 + 60,
      draw(ctx, y) { drawLines(ctx, lines, M, y + 40, 28, 40, { color: SOFT, soft: SOFT }); },
    });
  }
  return out;
}

function footer(ctx, y, text) {
  ctx.save();
  ctx.font = font(600, 26);
  const label = text ? `Buttercup  ·  ${text}` : 'Buttercup';
  const tw = ctx.measureText(label).width;
  const x = (W - tw - 40) / 2;
  asterisk(ctx, x + 12, y - 9, 22, FAINT, 3.5);
  ctx.fillStyle = FAINT;
  ctx.fillText(label, x + 40, y);
  ctx.restore();
}

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, c.width, c.height);
  return [c, ctx];
}

const toBytes = (canvas, type, q) => new Promise((res, rej) =>
  canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => res(new Uint8Array(a))) : rej(new Error('Não consegui gerar a imagem'))), type, q));

/* ---------- API ---------- */
async function prepare(r, opts) {
  await Promise.all(['700 84px "League Spartan"', '400 34px Urbanist', '500 30px Urbanist', '600 28px Urbanist', '700 34px Urbanist']
    .map((f) => document.fonts?.load(f).catch(() => null)));
  let photo = null;
  if (opts.photo) {
    photo = await new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = opts.photo;
    });
  }
  const [, measure] = newCanvas(1, 1);
  return blocks(measure, r, { k: 1, tone: () => 0, ...opts, photo });
}

// Uma imagem comprida com a receita inteira → { blob, file, url }
export async function recipeImage(r, opts) {
  const list = await prepare(r, opts);
  const total = list.reduce((a, b) => a + b.h, 0) + FOOT;
  const s = Math.min(1, Math.sqrt(MAX_AREA / (W * total)));
  const [canvas, ctx] = newCanvas(W * s, total * s);
  ctx.scale(s, s);
  let y = 0;
  for (const b of list) { b.draw(ctx, y); y += b.h; }
  footer(ctx, total - 64);
  const bytes = await toBytes(canvas, 'image/jpeg', 0.92);
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  return { blob, name: `${slugify(r.name)}.jpg`, pages: 1 };
}

// Separa os blocos em páginas A4 (títulos nunca ficam sozinhos no fim da página)
export function paginate(list, pageH = PAGE_H, top = M, bottom = FOOT) {
  const pages = [[]];
  let y = 0;
  const limit = pageH - bottom;
  list.forEach((b, i) => {
    let need = b.h;
    for (let j = i; list[j]?.keep && list[j + 1]; j++) need += list[j + 1].h; // título + o que vem depois
    if (pages.at(-1).length && y + Math.min(need, limit - top) > limit) { pages.push([]); y = top; }
    pages.at(-1).push({ b, y });
    y += b.h;
  });
  return pages;
}

// PDF com páginas A4 → { blob, name, pages }
export async function recipePdf(r, opts) {
  const list = await prepare(r, { ...opts, pdf: true });
  const pages = paginate(list);
  const jpgs = [];
  for (const [i, page] of pages.entries()) {
    const [canvas, ctx] = newCanvas(W, PAGE_H);
    for (const { b, y } of page) b.draw(ctx, y);
    footer(ctx, PAGE_H - 64, pages.length > 1 ? `${i + 1} de ${pages.length}` : '');
    jpgs.push({ jpeg: await toBytes(canvas, 'image/jpeg', 0.9), width: W, height: PAGE_H });
  }
  const blob = new Blob([buildPdf(jpgs)], { type: 'application/pdf' });
  return { blob, name: `${slugify(r.name)}.pdf`, pages: pages.length, preview: jpgs[0] };
}
