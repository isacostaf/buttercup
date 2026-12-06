// POST /api/link  { id, color }  (com o token de login do app)
// Devolve o link público e assinado da receita: { url }.
import { readJson, send, userFromToken, userOwnsRecipe, signShare, siteOrigin } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const devBypass = process.env.BUTTERCUP_DEV_NO_AUTH === '1';
    if (!devBypass && !(await userFromToken(token))) return send(res, 401, { error: 'Entre no app de novo' });

    const { id, color } = await readJson(req);
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return send(res, 400, { error: 'Receita inválida' });
    if (!devBypass && !(await userOwnsRecipe(token, id))) return send(res, 404, { error: 'Receita não encontrada' });
    return send(res, 200, { url: `${siteOrigin(req)}/r/${signShare(String(id || ''), color)}` });
  } catch (err) {
    return send(res, 500, { error: err.message });
  }
}
