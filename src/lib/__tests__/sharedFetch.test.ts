import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedFetch } from '../sharedFetch.ts';

const setup = () => {
  let t = 1000;
  let calls = 0;
  let fail = false;
  const f = sharedFetch(async (key) => {
    calls++;
    await new Promise((r) => setTimeout(r, 2));
    if (fail) throw new Error('réseau coupé');
    return `${key}#${calls}`;
  }, 60_000, () => t);
  return { f, calls: () => calls, advance: (ms: number) => (t += ms), setFail: (v: boolean) => (fail = v) };
};

test('deux écrans en même temps partagent une seule requête', async () => {
  const s = setup();
  const [a, b] = await Promise.all([s.f.get('2026-12-03'), s.f.get('2026-12-03')]);
  assert.equal(a, b);
  assert.equal(s.calls(), 1);
});

test('une réponse récente est rendue sans réseau ; périmée, elle est redemandée', async () => {
  const s = setup();
  await s.f.get('j');
  await s.f.get('j');
  assert.equal(s.calls(), 1);
  s.advance(61_000);
  assert.equal(await s.f.get('j'), 'j#2');
  assert.equal(await s.f.get('j', { refresh: true }), 'j#3');
});

test('peek donne la dernière réponse connue, et un échec ne l’efface pas', async () => {
  const s = setup();
  assert.equal(s.f.peek('j'), undefined);
  await s.f.get('j');
  s.setFail(true);
  await assert.rejects(s.f.get('j', { refresh: true }));
  assert.equal(s.f.peek('j'), 'j#1');
  s.setFail(false);
  assert.equal(await s.f.get('j', { refresh: true }), 'j#3');
});

test('les clés sont indépendantes', async () => {
  const s = setup();
  await s.f.get('a');
  assert.equal(s.f.peek('b'), undefined);
  await s.f.get('b');
  assert.equal(s.calls(), 2);
});

test('clear oublie les réponses : la demande suivante repart au réseau', async () => {
  const s = setup();
  await s.f.get('j');
  s.f.clear();
  assert.equal(s.f.peek('j'), undefined);
  await s.f.get('j');
  assert.equal(s.calls(), 2);
});
