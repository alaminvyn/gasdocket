import { makeBaseExample } from './receipt-fixture.mjs';

export const slots = Object.freeze([
  { id: 'app-a', name: 'Atlas', color: 'violet' },
  { id: 'app-b', name: 'Beacon', color: 'blue' },
  { id: 'app-c', name: 'Current', color: 'silver' },
]);
export const MAX_RECEIPTS = 32;
export const MAX_FILE = 48 * 1024;

export function validateManifest(value) {
  if (value?.source === 'base-history') {
    const known = makeBaseExample();
    if (JSON.stringify(value) !== JSON.stringify(known)) {
      throw Error('Use the published Base fixture to label receipts as historical.');
    }
    return known;
  }
  if (value?.type !== 'gasdocket-manifest-v1' || value?.source !== 'synthetic' ||
      typeof value.name !== 'string' || !value.name.trim() || value.name.length > 80 ||
      !Number.isSafeInteger(value.chainId) || value.chainId < 1 ||
      typeof value.entryPoint !== 'string' || !/^0x[0-9a-f]{40}$/.test(value.entryPoint) ||
      typeof value.paymaster !== 'string' || !/^0x[0-9a-f]{40}$/.test(value.paymaster) ||
      !Array.isArray(value.receipts) || value.receipts.length < 1 ||
      value.receipts.length > MAX_RECEIPTS) {
    throw Error('Use a GasDocket synthetic manifest with 1–32 receipts.');
  }
  const ids = new Set();
  const logs = new Set();
  for (const row of value.receipts) {
    if (typeof row?.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(row.id) ||
        typeof row.wei !== 'string' || !/^(0|[1-9][0-9]{0,77})$/.test(row.wei) ||
        BigInt(row.wei) >= (1n << 256n) ||
        typeof row.success !== 'boolean' ||
        typeof row.transaction !== 'string' || !/^0x[0-9a-f]{64}$/.test(row.transaction) ||
        !Number.isSafeInteger(row.logIndex) || row.logIndex < 0) {
      throw Error('A receipt has an invalid identifier, log locator, or wei amount.');
    }
    const locator = [row.transaction, row.logIndex].join('/');
    if (ids.has(row.id) || logs.has(locator)) throw Error('Receipt IDs and transaction log positions must be unique.');
    ids.add(row.id);
    logs.add(locator);
  }

  return {
    type: value.type, source: value.source, name: value.name.trim(), chainId: value.chainId,
    entryPoint: value.entryPoint, paymaster: value.paymaster,
    receipts: value.receipts.map(({ id, transaction, logIndex, success, wei }) =>
      ({ id, transaction, logIndex, success, wei })),
  };
}

export function makeExample() {
  const address = (value) => '0x' + value.padStart(40, '0');
  const receipts = Array.from({ length: MAX_RECEIPTS }, (_, index) => ({
    id: 'op-' + String(index).padStart(2, '0'),
    transaction: '0x' + (Math.floor(index / 2) + 1).toString(16).padStart(64, '0'),
    logIndex: index % 2,
    success: index !== 19,
    wei: String(index === 0 || index === 31 ? 20_000_000_000_000n :
      index === 1 ? 9_007_199_254_740_993n : BigInt(index) * 917_123_432_111n),
  }));
  return validateManifest({
    type: 'gasdocket-manifest-v1', source: 'synthetic', name: 'Sponsor period close',
    chainId: 11155111, entryPoint: address('71727'), paymaster: address('d0c'), receipts,
  });
}

export function isExampleManifest(manifest) {
  const fingerprint = JSON.stringify(manifest);
  return fingerprint === JSON.stringify(makeExample()) || fingerprint === JSON.stringify(makeBaseExample());
}

export function exampleClaims(manifest, slot, corrected = false) {
  if (!isExampleManifest(manifest)) {
    throw Error('Example assignments require a built-in manifest.');
  }
  const receipts = manifest.receipts.map(row => row.id);
  if (manifest.source === 'base-history') {
    if (slot === 'app-a') return [receipts.at(-1)];
    if (slot === 'app-b') return [corrected ? receipts[0] : receipts.at(-1)];
    if (slot === 'app-c') return receipts.slice(1, -1);
  } else {
    if (slot === 'app-a') return [...receipts.slice(1, 11), receipts[31]];
    if (slot === 'app-b') return [...receipts.slice(11, 21), receipts[corrected ? 0 : 31]];
    if (slot === 'app-c') return receipts.slice(21, 31);
  }
  throw Error('Choose a contributor slot.');
}

export function readFilePacket(file) {
  if (!file || file.size < 1 || file.size > MAX_FILE) {
    throw Error('Choose a nonempty JSON file under 48 KB.');
  }
  return file.text().then((text) => {
    try { return JSON.parse(text); }
    catch { throw Error('This file is not valid JSON.'); }
  });
}

export function formatWei(value) {
  return BigInt(value).toLocaleString('en-US');
}

export function formatEth(value, decimals = 5) {
  const amount = BigInt(value);
  const positive = amount < 0n ? -amount : amount;
  const digits = positive.toString().padStart(19, '0');
  const whole = digits.slice(0, -18);
  const decimal = digits.slice(-18);
  const first = decimal.search(/[1-9]/);
  const precision = whole === '0' && first >= 0 ? Math.max(decimals, first + 3) : decimals;
  const fraction = decimal.slice(0, precision).replace(/0+$/, '');
  return (amount < 0n ? '−' : '') + whole + (fraction ? '.' + fraction : '') + ' ETH';
}

export function makeSummary(session, current, baseline, readyForHumanSignOff) {
  const fold = (result) => ({
    counts: {
      receipts: result.counts.length,
      matched: result.counts.filter(count => count === 1).length,
      missing: result.counts.filter(count => count === 0).length,
      multiplyReported: result.counts.filter(count => count > 1).length,
    },
    exactWei: result.gas,
  });
  return {
    type: 'gasdocket-reconciliation-v1',
    status: current.exceptions.length ? 'exceptions-open' :
      readyForHumanSignOff ? 'ready-for-human-sign-off' : 'review-pending',
    scope: {
      receiptSource: session.manifest.source,
      assignmentSource: 'synthetic',
      chainId: session.manifest.chainId,
      manifestDigest: session.manifestDigest,
    },
    result: fold(current),
    baseline: baseline && baseline !== current ? fold(baseline) : null,
    limitations: 'Prepared for human review from synthetic billing assignments. Contributor attribution and independent certification of remote computation are unavailable.',
  };
}
