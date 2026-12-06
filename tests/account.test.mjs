// Testes da conta: mensagens de erro em português, e-mail válido e links que chegam por e-mail.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { authError, validEmail, parseEmailLink, PASSWORD_MIN, installContext } from '../public/lib.js';

describe('mensagens de erro da conta', () => {
  const cases = [
    ['Invalid login credentials', 'E-mail ou senha incorretos.'],
    ['Email not confirmed', 'Confirme seu e-mail primeiro: abra o link que enviamos.'],
    ['User already registered', 'Já existe uma conta com esse e-mail. Toque em Entrar.'],
    ['Signups not allowed for this instance', 'Novos cadastros estão desligados no momento.'],
    ['Password should be at least 6 characters.', `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`],
    ['New password should be different from the old password.', 'A senha nova precisa ser diferente da antiga.'],
    ['email rate limit exceeded', 'Muitas tentativas. Espere um minuto e tente de novo.'],
    ['For security purposes, you can only request this after 42 seconds.', 'Muitas tentativas. Espere um minuto e tente de novo.'],
    ['Unable to validate email address: invalid format', 'Esse e-mail não parece certo.'],
    ['Failed to fetch', 'Não consegui agora. Verifique a internet e tente de novo.'],
  ];
  for (const [msg, expected] of cases) test(msg, () => assert.equal(authError(new Error(msg)), expected));
  test('sem erro nenhum não quebra', () => assert.match(authError(undefined), /Não consegui/));
});

describe('validEmail', () => {
  test('aceita e-mails normais', () => {
    for (const e of ['ana@gmail.com', ' ana.clara+receitas@empresa.com.br ']) assert.equal(validEmail(e), true, e);
  });
  test('recusa o resto', () => {
    for (const e of ['', 'ana', 'ana@', 'ana@gmail', '@gmail.com', 'ana @gmail.com', null]) assert.equal(validEmail(e), false, String(e));
  });
});

describe('link que chega por e-mail', () => {
  test('senha nova', () => {
    assert.deepEqual(parseEmailLink('#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=recovery'),
      { access_token: 'aaa', refresh_token: 'bbb', type: 'recovery' });
  });
  test('confirmação de conta', () => {
    assert.equal(parseEmailLink('#access_token=a&refresh_token=b&type=signup').type, 'signup');
    assert.equal(parseEmailLink('#/access_token=a&refresh_token=b').type, 'signup');
  });
  test('link vencido', () => {
    assert.deepEqual(parseEmailLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'),
      { error: 'otp_expired' });
  });
  test('rotas normais do app não são link de e-mail', () => {
    for (const h of ['', '#/', '#/r/6f0c6a0e-1111-4222-8333-444455556666', '#/nova', undefined]) assert.equal(parseEmailLink(h), null, String(h));
  });
});

describe('installContext (onde o app está aberto)', () => {
  const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0';
  const TIKTOK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0 BytedanceWebview/d8a21c6';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

  test('aberto pelo ícone', () => assert.equal(installContext(SAFARI, true), 'app'));
  test('Safari do iPhone e do iPad', () => {
    assert.equal(installContext(SAFARI), 'safari');
    assert.equal(installContext(IPAD), 'safari');
  });
  test('Chrome do iPhone e navegadores dentro de apps', () => {
    for (const ua of [CHROME_IOS, INSTAGRAM, TIKTOK]) assert.equal(installContext(ua), 'other');
  });
  test('computador e Android seguem direto', () => {
    assert.equal(installContext(ANDROID), 'desktop');
    assert.equal(installContext(MAC), 'desktop');
    assert.equal(installContext(''), 'desktop');
  });
});
