# GasDocket

**Close the books. Keep the records private.**

[Production workspace](https://gasdocket.vercel.app/) · [Reviewer guide](https://gasdocket.vercel.app/review.html) · [Trust boundaries](docs/ARCHITECTURE.md) · [GasDocket.pdf](output/pdf/GasDocket.pdf)

GasDocket reconciles ERC-4337 gas sponsorship charges across three independently maintained billing reports. Each contributor encrypts its receipt assignments with the close owner’s Primus BFV public key. An independent evaluator adds the ciphertexts. The owner opens only the pooled count vector and reconciles it against the frozen receipt manifest.

## Reproduce the defining case

1. Open **Close Studio** and pick **Run guided close**. Primus evaluates three synthetic billing reports in separate browser workers.
2. Inspect **op-00** and **op-31**. One is missing and one is charged twice. Each costs **20,000,000,000,000 wei**. The aggregate invoice net difference is zero.
3. Pick **Apply Beacon correction**. Revision 2 replaces revision 1. All **32 receipts** match.
4. Export the summary to compare the two closes. It contains exact wei totals and aggregate counts. Receipt IDs and private assignments stay out of the summary.

The [separate-browser reviewer guide](https://gasdocket.vercel.app/review.html) exercises the same Primus modules through real setup, report, revision notice, and pooled-result file handoffs. The built-in receipts and claims are synthetic. GasDocket does not query or authenticate blockchain records.

## Run locally

Use Node.js 22 or later. The static app has no runtime package install.

```sh
npm run dev
npm test
```

Open [the local workspace](http://127.0.0.1:4173/). A fresh encryption session starts in the owner browser. The owner must keep that tab open.

The [browser audit](scripts/browser-audit.mjs) uses Playwright and Chrome. Set `GASDOCKET_PLAYWRIGHT` to your Playwright module path and `GASDOCKET_CHROME` to your Chromium executable if needed. Run `npm run audit:browser` for local tests. Set `GASDOCKET_URL` to the production origin for deployed tests.

## Verification and scope

[Release audit](docs/RELEASE-AUDIT.md) · [Production browser checks](docs/production-audit.json) · [Brand assets](public/brand/)

The unit suite covers 128 decrypted position-count combinations, a single-receipt manifest, equal-net exceptions, revision replacement, exact arithmetic and export, stale and malformed packets, and invalid decrypted values. The [feasibility checkpoint](checkpoint/feasibility/README.md) preserves two separate-browser runs, the adapter source, and the dependency lockfile. Production builds use the same [three WASM binaries](public/wasm/) at Primus revision `15eb8a37d10edbfc63164f2474f2ebb0bd490917`.

This release covers one frozen manifest of 1–32 synthetic receipts per close. It reconciles native gas cost in wei and does not post charges or settle funds. The scheme uses experimental parameters. The evaluator and owner must remain separate, and submitters and delivery channels are trusted. See [architecture and security](docs/ARCHITECTURE.md).

[Desktop](docs/screenshots/desktop.png) · [Mobile](docs/screenshots/mobile.png) · [Introduction](docs/screenshots/introduction.png) · [Contributor](docs/screenshots/contributor.png) · [Evaluator](docs/screenshots/evaluator.png) · [Corrected close](docs/screenshots/corrected.png)
