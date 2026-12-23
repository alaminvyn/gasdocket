# Historical Base receipt fixture

GasDocket ships three public ERC-4337 `UserOperationEvent` records from Base mainnet, chain ID 8453. The fixture uses EntryPoint v0.7 at `0x0000000071727de22e5e9d8baf0edac6f37da032` and one paymaster address, `0x777777777777aec03fd955926dbf81597e66834c`. The example’s billing assignments are synthetic. [EntryPoint v0.7 release](https://github.com/eth-infinitism/account-abstraction/releases/tag/v0.7.0) · [Event interface](https://github.com/eth-infinitism/account-abstraction/blob/v0.7.0/contracts/interfaces/IEntryPoint.sol)

## Collection check

On 2026-12-23 at 23:29 UTC, a read-only Base RPC returned chain ID 8453 and finalized height 74,383,776. The bounded `eth_getLogs` query used the EntryPoint address and event topic. Each selected event matched a log in an `eth_getTransactionReceipt` response for a successful transaction by address, full topics and data, block hash and number, transaction hash, and log index. The ABI data words encode nonce, success, actual gas cost, and actual gas used. The checked-in file preserves those topics and bytes for independent decoding. [PublicNode Base endpoint](https://base.publicnode.com/) · [Raw evidence](../public/fixtures/base-receipt-evidence.json)

| Receipt | Block | Log index | Recorded gas cost in wei | Source |
| --- | ---: | ---: | ---: | --- |
| base-op-00 | 74,383,555 | 19 | 2,542,125,436,440 | [Transaction receipt](https://basescan.org/tx/0xeeb16e1db72a17de0464f6e3afa289b808e1ccca7de075ea3b2a3c7e47419543) |
| base-op-01 | 74,383,589 | 46 | 1,138,067,268,704 | [Transaction receipt](https://basescan.org/tx/0xc1754cb6f75fb2e420f6e7043556f29ab17487a04e8f577c9decafea99f7aab5) |
| base-op-02 | 74,383,590 | 26 | 1,951,054,183,632 | [Transaction receipt](https://basescan.org/tx/0x28609be99d816c7c6b4cccb6b7b6fce97f40d9af56dab85132781df82c7b444b) |

The three recorded costs sum to **5,631,246,888,776 wei**. In the guided workflow, genuine Primus aggregation produces counts **[0, 1, 2]** and a net difference of **−591,071,252,808 wei**. Beacon revision 2 changes the pooled counts to **[1, 1, 1]**. The app uses a frozen local copy. Provenance is a read-only public RPC cross-check at collection, with no Primus attestation or zkTLS capture. [Reviewer guide](https://gasdocket.vercel.app/review.html#base-receipts) · [Independent plaintext test reference](../tests/reconciliation.test.mjs)
