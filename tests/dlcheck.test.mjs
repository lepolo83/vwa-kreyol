import test from 'node:test';
import assert from 'node:assert/strict';
import { checkResponse, checkSize, VoiceBlockedError, isBlocked } from '../src/lib/dlcheck.js';
import { raw } from '../src/i18n.js';
const D = new Proxy({}, { get: (_, k) => raw(k) });

const resp = (status, type, body = 'x') => new Response(body, { status, headers: type ? { 'content-type': type } : {} });

test('réponses 403 / 405 / 429 → VoiceBlockedError', () => {
  for (const s of [403, 405, 429]) {
    assert.throws(() => checkResponse(resp(s, 'text/plain')), (e) => e instanceof VoiceBlockedError && isBlocked(e) && e.reason === 'http ' + s);
  }
});

test('page HTML de vérification / captcha (même en 200) → VoiceBlockedError', () => {
  assert.throws(() => checkResponse(resp(200, 'text/html; charset=UTF-8', '<title>Human Verification</title>')), (e) => isBlocked(e) && e.reason === 'html');
});

test('taille incorrecte → VoiceBlockedError', () => {
  assert.throws(() => checkSize(2115, 63201294), (e) => isBlocked(e));
  assert.doesNotThrow(() => checkSize(63201294, 63201294));
});

test('fichier attendu accepté (octet-stream, json, sans type)', () => {
  for (const t of ['application/octet-stream', 'application/json', 'text/plain; charset=utf-8', null]) assert.doesNotThrow(() => checkResponse(resp(200, t)));
});

test('une erreur ordinaire n\'est pas « bloquée »', () => {
  assert.equal(isBlocked(new Error('autre')), false);
  assert.equal(isBlocked(null), false);
});

test('message clair en créole ET en français + bouton Réessayer', () => {
  assert.equal(D['vo.blocked'][0], 'Sèvè vwa a bloke telechajman an. Eseye ankò pita, oswa louvri aplikasyon an nan Chrome.');
  assert.match(D['vo.blocked'][1], /^Le serveur des voix a bloqué le téléchargement\. Réessayez plus tard ou ouvrez l.app dans Chrome\.$/);
  assert.deepEqual(D['common.retry'], ['Eseye ankò', 'Réessayer']);
});
