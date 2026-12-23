import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRole } from '../public/engine.mjs';
import { exampleClaims, makeExample, makeSummary, validateManifest, formatEth, slots } from '../public/model.mjs';

Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
const binaries = {};
for (const role of ['owner', 'contributor', 'evaluator']) {
  binaries[role] = await readFile(new URL('../public/wasm/' + role + '.wasm', import.meta.url));
}
const manifest = makeExample();
const ids = slots.map(slot => slot.id);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function openCase(input = manifest) {
  const owner = (await createRole('owner', binaries.owner)).actions;
  const evaluator = (await createRole('evaluator', binaries.evaluator)).actions;
  const { packet: setup } = await owner.start(input);
  await evaluator.install(setup);
  const contributors = await Promise.all(ids.map(async () => {
    const { actions } = await createRole('contributor', binaries.contributor);
    await actions.install(setup);
    return actions;
  }));
  const caseState = { owner, evaluator, setup, contributors, reports: [] };
  caseState.send = async (index, revision, receiptIds) => {
    const prepared = await contributors[index].seal({ contributor: ids[index], revision, receiptIds });
    await evaluator.accept(prepared.report);
    owner.acceptNotice(prepared.notice);
    caseState.reports[index] = prepared;
    return prepared;
  };
  return caseState;
}

function reference(receipts, claims) {
  const counts = receipts.map(({ id }) => claims.reduce((total, list) => total + Number(list.includes(id)), 0));
  const chain = receipts.reduce((total, { wei }) => total + BigInt(wei), 0n);
  const cost = new Map(receipts.map(({ id, wei }) => [id, BigInt(wei)]));
  const booked = claims.flat().reduce((total, id) => total + cost.get(id), 0n);
  return { counts, chainWei: String(chain), bookedWei: String(booked), netWei: String(booked - chain) };
}

test('all 32 coefficient positions reproduce each supported count 0–3', async () => {
  const close = await openCase();
  for (let offset = 0; offset < 4; offset++) {
    const intended = manifest.receipts.map((_, index) => (index + offset) % 4);
    const claims = [];
    for (let party = 0; party < 3; party++) {
      claims[party] = manifest.receipts.filter((_, i) => intended[i] > party).map(row => row.id);
      await close.send(party, offset + 1, claims[party]);
    }
    const actual = await close.owner.open((await close.evaluator.pool()).packet);
    const expected = reference(manifest.receipts, claims);
    assert.deepEqual(actual.counts, expected.counts);
    for (const field of ['chainWei', 'bookedWei', 'netWei']) assert.equal(actual.gas[field], expected[field]);
  }
});

test('equal-net exceptions, revision replacement and minimized exact export', async () => {
  const close = await openCase();
  await assert.rejects(close.evaluator.pool(), /missing contributor/);
  for (let party = 0; party < 3; party++) await close.send(party, 1, exampleClaims(manifest, ids[party]));
  const initial = (await close.evaluator.pool()).packet;
  const before = await close.owner.open(initial);
  assert.deepEqual(before.exceptions.map(row => [row.id, row.count]), [['op-00', 0], ['op-31', 2]]);
  assert.deepEqual(before.gas, {
    chainWei: '9472744527240497', bookedWei: '9472744527240497', omittedWei: '20000000000000',
    excessWei: '20000000000000', netWei: '0',
  });
  const originalBeacon = close.reports[1];
  await close.send(1, 2, exampleClaims(manifest, 'app-b', true));
  await assert.rejects(close.evaluator.accept(originalBeacon.report), /stale revision/);
  assert.throws(() => close.owner.acceptNotice(originalBeacon.notice), /stale revision/);
  await assert.rejects(close.owner.open(initial), /stale result/);
  const after = await close.owner.open((await close.evaluator.pool()).packet);
  assert.ok(after.counts.every(count => count === 1));
  const exportData = makeSummary(close.setup, after, before);
  assert.equal(exportData.status, 'reconciled');
  assert.equal(exportData.baseline.exactWei.excessWei, '20000000000000');
  assert.equal(exportData.result.counts.matched, 32);
  const summary = JSON.stringify(exportData);
  for (const item of ['op-00', 'op-31', 'app-b', 'ciphertext', 'publicKey']) assert.ok(!summary.includes(item));
});

test('wrong session, malformed reports, duplicate slot and unauthenticated input checks', async () => {
  const close = await openCase();
  const wrong = await openCase();
  const sample = await close.send(0, 1, ['op-00']);
  await assert.rejects(wrong.evaluator.accept(sample.report), /foreign or stale close binding/);
  await assert.rejects(close.contributors[0].seal({ contributor: 'app-a', revision: 2, receiptIds: ['op-00','op-00'] }), /unknown or duplicate/);
  await assert.rejects(close.evaluator.accept(sample.report), /stale revision/);
  await assert.rejects(close.evaluator.accept({ ...sample.report, revision: 3 }), /nonsequential/);
  await assert.rejects(close.evaluator.accept({ ...sample.report, revision: 2, ciphertext: '$$' }), /invalid base64/);
  const truncated = Buffer.from(sample.report.ciphertext, 'base64').subarray(0, -1);
  await assert.rejects(close.evaluator.accept({ ...sample.report, revision: 2,
    ciphertext: truncated.toString('base64'), cipherDigest: sha(truncated) }), /native rejected validate_report/);
  await assert.rejects(close.evaluator.accept({ ...sample.report, revision: 2, manifestDigest: '0'.repeat(64) }), /foreign/);
  assert.equal(close.owner.seal, undefined);
  assert.equal(close.evaluator.open, undefined);
  assert.equal(close.contributors[0].open, undefined);
});

test('1-receipt manifest accepts zero-padded coefficients and exact uint256 costs', async () => {
  const input = { ...manifest, receipts: [{...manifest.receipts[0], wei: String((1n << 256n) - 1n)}] };
  const close = await openCase(input);
  for (let i = 0; i < 3; i++) await close.send(i, 1, i === 0 ? ['op-00'] : []);
  const outcome = await close.owner.open((await close.evaluator.pool()).packet);
  assert.deepEqual(outcome.counts, [1]);
  assert.equal(outcome.gas.chainWei, input.receipts[0].wei);
  assert.equal(outcome.gas.netWei, '0');
  assert.throws(() => validateManifest({ ...manifest, receipts: [...manifest.receipts, manifest.receipts[0]] }), /1–32/);
  assert.throws(() => validateManifest({ ...manifest, receipts: [manifest.receipts[0], {...manifest.receipts[0], id:'new-id'}] }), /unique/);
  assert.throws(() => validateManifest({ ...input, receipts: [{...input.receipts[0], wei: String(1n << 256n)}] }), /invalid/);
});

async function syntheticAggregate(context, ...blobs) {
  const { instance } = await WebAssembly.instantiate(binaries.evaluator, {
    gas_gate: { random_fill: (pointer, length) =>
      crypto.getRandomValues(new Uint8Array(instance.exports.memory.buffer, pointer, length)) },
  });
  const api = instance.exports;
  const parts = [context, ...blobs].map(part => Buffer.from(part, 'base64'));
  const bytes = Buffer.concat(parts.flatMap(part => {
    const prefix = Buffer.alloc(4);
    prefix.writeUInt32LE(part.length);
    return [prefix, part];
  }));
  const pointer = api.reserve(bytes.length);
  new Uint8Array(api.memory.buffer, pointer, bytes.length).set(bytes);
  assert.equal(api.pool_reports(), 1);
  return Buffer.from(new Uint8Array(api.memory.buffer, api.packet_pointer(), api.packet_length()));
}

test('owner rejects an out-of-domain decrypted count with a synthetic negative fixture', async () => {
  const close = await openCase();
  for (let i = 0; i < 3; i++) await close.send(i, 1, ['op-00']);
  const result = (await close.evaluator.pool()).packet;
  const invalid = await syntheticAggregate(close.setup.context, result.ciphertext,
    close.reports[0].report.ciphertext, close.reports[1].report.ciphertext);
  await assert.rejects(close.owner.open({ ...result, ciphertext: invalid.toString('base64'),
    cipherDigest: sha(invalid) }), /native rejected open_aggregate/);
  assert.equal((await close.owner.open(result)).counts[0], 3);
});

test('display approximation keeps the exact wei separately', () => {
  assert.equal(formatEth('20000000000000'), '0.00002 ETH');
  assert.equal(formatEth('0'), '0 ETH');
  assert.equal(formatEth('-20000000000000'), '−0.00002 ETH');
});
