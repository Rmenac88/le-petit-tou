import test from 'node:test';
import assert from 'node:assert/strict';
import { onceAsync } from '../onceAsync.ts';

test('dix demandes simultanées ne déclenchent qu’une seule lecture et reçoivent la même valeur', async () => {
  let calls = 0;
  const id = onceAsync(async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    return `id-${calls}`;
  });
  const all = await Promise.all(Array.from({ length: 10 }, () => id.get()));
  assert.equal(calls, 1);
  assert.deepEqual(new Set(all), new Set(['id-1']));
  assert.equal(await id.get(), 'id-1');
});

test('un échec n’est pas mémorisé : la demande suivante réessaie', async () => {
  let calls = 0;
  const id = onceAsync(async () => {
    calls++;
    if (calls === 1) throw new Error('coffre indisponible');
    return 'ok';
  });
  await assert.rejects(id.get());
  assert.equal(await id.get(), 'ok');
  assert.equal(calls, 2);
});

test('set remplace la valeur partagée (profil restauré)', async () => {
  const id = onceAsync(async () => 'ancien');
  assert.equal(await id.get(), 'ancien');
  id.set('nouveau');
  assert.equal(await id.get(), 'nouveau');
});
