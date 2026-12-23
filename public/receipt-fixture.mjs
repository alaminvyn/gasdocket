import evidence from './fixtures/base-receipt-evidence.json' with { type: 'json' };

export const baseReceiptEvidence = evidence;

export function makeBaseExample() {
  const receipts = evidence.transactions.flatMap(transaction => transaction.events.map(event => ({
    transaction: transaction.hash,
    logIndex: event.logIndex,
    success: event.success,
    wei: event.actualGasCostWei,
    userOpHash: event.topics[1],
    blockNumber: transaction.blockNumber,
    blockHash: transaction.blockHash,
  }))).map((receipt, index) => ({ id: 'base-op-' + String(index).padStart(2, '0'), ...receipt }));
  return {
    type: 'gasdocket-manifest-v1',
    source: 'base-history',
    name: 'Base receipt close',
    chainId: evidence.chainId,
    entryPoint: evidence.entryPoint,
    paymaster: evidence.paymaster,
    receipts,
  };
}
