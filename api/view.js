// GET /r/<link>  (a Vercel reescreve para /api/view?t=<link>)
// Página pública, só de leitura, de uma receita compartilhada por link.
// GET /api/view?t=<link>&photo=1 devolve a foto (usada na página e na prévia do WhatsApp).
import { send, verifyShare, readRecipe, siteOrigin } from './_lib.js';
import {
  esc, hue, isSection, sectionName, countItems, scaleText, scaleStep, linkifyText, HEADER_COLORS, TONE_COLORS,
} from '../public/lib.js';

const ICON_LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg>';
const ASTERISK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"/></svg>';

function page(res, status, html, maxAge = 60) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=${maxAge}, s-maxage=${maxAge * 5}`);
  res.setHeader('X-Robots-Tag', 'noindex');
  res.end(html);
}

const shell = ({ title, head = '', colors, body }) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${colors[0]}">
<title>${esc(title)}</title>
${head}
<link rel="icon" type="image/png" href="/icon-192.png">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=League+Spartan:wght@700&family=Urbanist:wght@400;500;600;700&display=swap">
<style>
:root { --h1:${colors[0]}; --h2:${colors[1]}; --h3:${colors[2]}; --h4:${colors[3]}; --h5:${colors[4]};
  --ink:#23252B; --soft:#7C7F8A; --faint:#A9ABB3; --line:#ECECEF; --bg:#FFFFFF;
  --accent: color-mix(in srgb, var(--h1) 58%, #1F2433); }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-text-size-adjust: 100%; }
body { font-family: Urbanist, -apple-system, BlinkMacSystemFont, system-ui, sans-serif; color: var(--ink); background: var(--bg); -webkit-font-smoothing: antialiased; }
.wrap { width: 100%; max-width: 720px; margin: 0 auto; padding: 0 max(20px, env(safe-area-inset-left)); }
.top { padding: calc(env(safe-area-inset-top) + 22px) 0 0;
  background: radial-gradient(120% 80% at 12% 0%, var(--h4) 0%, transparent 60%), linear-gradient(180deg, var(--h1) 0%, var(--h2) 45%, var(--h3) 80%, var(--bg) 100%); }
.top.has-photo { background-size: 100% 78%; background-repeat: no-repeat; }
.brand { display: inline-flex; align-items: center; gap: 10px; color: #fff; font-family: 'League Spartan', Urbanist, sans-serif; font-weight: 700; font-size: 20px; letter-spacing: .2px; text-decoration: none; text-shadow: 0 1px 10px rgba(40,50,80,.2); }
.brand svg { width: 28px; height: 28px; filter: drop-shadow(0 0 8px rgba(255,255,255,.6)); }
.photo { margin-top: 22px; width: 100%; aspect-ratio: 16 / 11; object-fit: cover; display: block; border-radius: 26px; background: var(--h5); box-shadow: 0 16px 40px rgba(35,45,75,.2); }
.no-photo { height: 36px; }
h1 { margin-top: 26px; font-family: 'League Spartan', Urbanist, sans-serif; font-weight: 700; font-size: clamp(34px, 9vw, 48px); line-height: 1.04; letter-spacing: .2px; }
.tags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.tag { padding: 5px 13px; border-radius: 999px; font-size: 15px; font-weight: 600; }
.meta { margin-top: 14px; color: var(--soft); font-size: 15px; font-weight: 500; }
h2 { display: flex; align-items: center; gap: 14px; margin: 34px 0 10px; font-family: 'League Spartan', Urbanist, sans-serif; font-weight: 700; font-size: 25px; letter-spacing: .2px; }
h2::after { content: ''; flex: 1; height: 2px; background: var(--line); border-radius: 2px; }
.sec { margin: 16px 0 4px; font-size: 14px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--accent); }
ul, ol { list-style: none; }
.ing li, .steps li { cursor: pointer; -webkit-tap-highlight-color: transparent; transition: opacity .15s; }
.ing li { position: relative; padding: 7px 0 7px 26px; font-size: 17px; line-height: 1.45; }
.ing li::before { content: ''; position: absolute; left: 4px; top: 16px; width: 8px; height: 8px; border-radius: 50%; background: var(--h1); }
.qty { font-weight: 700; }
.aside { color: var(--soft); }
.steps { counter-reset: s; }
.steps li { position: relative; padding: 8px 0 10px 46px; font-size: 17px; line-height: 1.5; counter-increment: s; }
.steps li::before { content: counter(s); position: absolute; left: 0; top: 7px; width: 30px; height: 30px; border-radius: 50%; background: var(--accent); color: #fff; font-size: 14px; font-weight: 700; display: grid; place-items: center; }
li.done { opacity: .38; text-decoration: line-through; text-decoration-thickness: 1.5px; }
.notes { margin-top: 4px; padding: 18px 20px; border-radius: 20px; background: color-mix(in srgb, var(--h5) 45%, #fff); font-size: 16px; line-height: 1.55; white-space: pre-line; }
.source { margin-top: 26px; font-size: 14px; color: var(--soft); line-height: 1.5; word-break: break-word; }
.source a { color: var(--accent); font-weight: 600; text-decoration: none; }
.source svg { width: 13px; height: 13px; vertical-align: -1px; margin-left: 3px; }
.hint { margin-top: 30px; font-size: 13px; color: var(--faint); text-align: center; }
.invite { margin-top: 36px; display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 22px; background: color-mix(in srgb, var(--h5) 40%, #fff); color: var(--ink); text-decoration: none; font-size: 15px; line-height: 1.35; }
.invite img { width: 52px; height: 52px; border-radius: 13px; flex: none; box-shadow: 0 6px 16px rgba(30,40,70,.15); }
.invite span { flex: 1; color: var(--soft); }
.invite strong { color: var(--ink); font-size: 16px; }
.invite svg { width: 20px; height: 20px; color: var(--faint); flex: none; }
footer { margin: 22px 0 calc(env(safe-area-inset-bottom) + 34px); display: flex; justify-content: center; }
footer span { display: inline-flex; align-items: center; gap: 8px; color: var(--faint); font-size: 14px; font-weight: 600; text-decoration: none; }
footer svg { width: 16px; height: 16px; }
.empty { min-height: 100dvh; display: grid; place-content: center; gap: 12px; text-align: center; padding: 24px; }
.empty .brand { justify-content: center; color: var(--accent); text-shadow: none; }
.empty p { color: var(--soft); font-size: 17px; }
@media print { .hint, .invite, footer { display: none; } .top { background: none; } .brand { color: var(--accent); } li.done { opacity: 1; text-decoration: none; } }
</style>
</head>
<body>
${body}
</body>
</html>`;

function notFound(res) {
  const colors = HEADER_COLORS.azul.c;
  return page(res, 404, shell({
    title: 'Receita não encontrada · Buttercup',
    colors,
    body: `<main class="empty"><span class="brand">${ASTERISK}Buttercup</span><p>Essa receita não existe mais<br>ou o link está incompleto.</p></main>`,
  }), 30);
}

export function renderRecipePage(r, { colors, photoUrl, pageUrl }) {
  const nIng = countItems(r.ingredients || []);
  const nStep = countItems(r.steps || []);
  const meta = [
    nIng && `${nIng} ${nIng === 1 ? 'ingrediente' : 'ingredientes'}`,
    nStep && `${nStep} ${nStep === 1 ? 'passo' : 'passos'}`,
  ].filter(Boolean).join(' · ');
  const list = (items, render) => {
    let html = '', open = false;
    for (const t of items) {
      if (isSection(t)) { if (open) html += '</ul>'; html += `<p class="sec">${esc(sectionName(t))}</p>`; open = false; continue; }
      if (!open) { html += '<ul>'; open = true; }
      html += `<li>${render(t)}</li>`;
    }
    return open ? html + '</ul>' : html;
  };
  // passos: numeração contínua mesmo com seções no meio
  const steps = () => {
    let html = '', open = false, n = 0;
    for (const t of r.steps) {
      if (isSection(t)) { if (open) html += '</ol>'; html += `<p class="sec">${esc(sectionName(t))}</p>`; open = false; continue; }
      if (!open) { html += `<ol class="steps" style="counter-reset: s ${n}">`; open = true; }
      n++;
      html += `<li>${scaleStep(t, 1)}</li>`;
    }
    return open ? html + '</ol>' : html;
  };
  const description = meta || 'Receita compartilhada do Buttercup';
  const head = [
    `<meta name="description" content="${esc(description)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="Buttercup">`,
    `<meta property="og:title" content="${esc(r.name)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(pageUrl)}">`,
    photoUrl ? `<meta property="og:image" content="${esc(photoUrl)}">` : '',
    `<meta name="twitter:card" content="${photoUrl ? 'summary_large_image' : 'summary'}">`,
  ].filter(Boolean).join('\n');

  const body = `
<header class="top ${photoUrl ? 'has-photo' : ''}">
  <div class="wrap">
    <span class="brand">${ASTERISK}Buttercup</span>
    ${photoUrl ? `<img class="photo" src="${esc(photoUrl)}" alt="Foto de ${esc(r.name)}">` : '<div class="no-photo"></div>'}
  </div>
</header>
<main class="wrap">
  <h1>${esc(r.name)}</h1>
  ${r.labels?.length ? `<div class="tags">${r.labels.map((l) => { const [bg, ink] = TONE_COLORS[hue(l)]; return `<span class="tag" style="background:${bg};color:${ink}">${esc(l)}</span>`; }).join('')}</div>` : ''}
  ${meta ? `<p class="meta">${meta}</p>` : ''}
  ${nIng ? `<h2>Ingredientes</h2><div class="ing">${list(r.ingredients, (t) => scaleText(t, 1))}</div>` : ''}
  ${nStep ? `<h2>Modo de preparo</h2>${steps()}` : ''}
  ${r.notes?.trim() ? `<h2>Observações</h2><p class="notes">${esc(r.notes.trim())}</p>` : ''}
  ${r.source?.trim() ? `<p class="source"><strong>Fonte:</strong> ${linkifyText(r.source.trim(), ICON_LINK)}</p>` : ''}
  ${nIng || nStep ? '<p class="hint">Toque num ingrediente ou passo para riscar.</p>' : ''}
  <a class="invite" href="/">
    <img src="/icon-192.png" alt="" width="52" height="52">
    <span><strong>Guarde suas receitas também</strong><br>Baixe o Buttercup, é grátis</span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
  </a>
  <footer><span>${ASTERISK}Feito com Buttercup</span></footer>
</main>
<script>
document.querySelectorAll('.ing li, .steps li').forEach(function (li) {
  li.addEventListener('click', function () { li.classList.toggle('done'); });
});
</script>`;
  return shell({ title: `${r.name} · Buttercup`, head, colors, body });
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Use GET');
  try {
    const url = new URL(req.url, 'http://x');
    const token = url.searchParams.get('t') || '';
    const link = verifyShare(token);
    if (!link) return notFound(res);

    // foto: devolve os bytes da imagem guardada (data URL) na receita
    if (url.searchParams.has('photo')) {
      const r = await readRecipe(link.id, 'photo,thumb');
      const m = String(r?.photo || r?.thumb || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
      if (!m) { res.statusCode = 404; return res.end(); }
      res.statusCode = 200;
      res.setHeader('Content-Type', m[1]);
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
      return res.end(Buffer.from(m[2], 'base64'));
    }

    const r = await readRecipe(link.id);
    if (!r) return notFound(res);
    const origin = siteOrigin(req);
    const v = Date.parse(r.updated_at) || 0; // muda quando a receita muda (atualiza a prévia)
    const colors = (HEADER_COLORS[link.color] || HEADER_COLORS.azul).c;
    return page(res, 200, renderRecipePage(r, {
      colors,
      photoUrl: r.has_photo ? `${origin}/api/view?t=${encodeURIComponent(token)}&photo=1&v=${v}` : null,
      pageUrl: `${origin}/r/${token}`,
    }));
  } catch (err) {
    console.error(err);
    return send(res, 500, 'Não consegui abrir a receita agora. Tente de novo.');
  }
}
