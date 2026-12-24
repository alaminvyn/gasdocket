# GasDocket

**Close the books. Keep the records private.**

[Production workspace](https://gasdocket.vercel.app/) · [Reviewer guide](https://gasdocket.vercel.app/review.html) · [Trust boundaries](docs/ARCHITECTURE.md) · [GasDocket.pdf](output/pdf/GasDocket.pdf)

GasDocket reconciles ERC-4337 gas sponsorship charges across three independently maintained billing reports. Each contributor encrypts its receipt assignments with the close owner’s Primus BFV public key. An independent evaluator adds the ciphertexts. The owner opens only the pooled count vector and reconciles it against the frozen receipt manifest.

## Reproduce the defining case

1. Open **Close Studio** and pick **Run guided close**. Primus evaluates three synthetic billing reports in separate browser workers.
2. Filter **Missing** and **Duplicate** to find **op-00** and **op-31**. Each costs **20,000,000,000,000 wei**. The net difference is zero. Mark the result reviewed.
3. Pick **Apply Beacon correction**. Revision 2 replaces revision 1. All **32 receipts** match. The **Resolved** filter shows **0 → 1** and **2 → 1**.
4. Review the corrected result, select **Prepare sign-off**, and export the report. It includes baseline and current exact wei totals and pooled counts by category.

The separate-browser path uses the same Primus modules with setup, report, revision notice, and pooled-result file handoffs. A replacement notice invalidates the prior pool and review until the owner opens the refreshed aggregate. [Reviewer guide](https://gasdocket.vercel.app/review.html)

**Run Base receipt example** reconciles three historical ERC-4337 operation receipts totaling **5,631,246,888,776 wei** with synthetic billing assignments. GasDocket loads the frozen fixture locally. [Collection evidence and transaction links](docs/BASE-RECEIPTS.md)

## Run locally

Use Node.js 22 or later. The static app has no runtime package install.

```sh
npm run dev
npm test
```

Open [the local workspace](http://127.0.0.1:4173/). A fresh encryption session starts in the owner browser. The owner must keep that tab open.

The [browser audit](scripts/browser-audit.mjs) uses Playwright and Chrome. Set `GASDOCKET_PLAYWRIGHT` to your Playwright module path and `GASDOCKET_CHROME` to your Chromium executable if needed. Run `npm run audit:browser` for local tests. Set `GASDOCKET_URL` to the production origin for deployed tests.

## Verification and scope

[Release audit](docs/RELEASE-AUDIT.md) · [v1.0.3 production checks](docs/polish-audit.json) · [v1.0.2 production checks](docs/production-audit.json) · [Brand assets](public/brand/)

The eight local tests cover 128 decrypted position-count combinations, a single-receipt manifest, equal-net exceptions, revision replacement, milestone invalidation, Base log decoding, exact arithmetic and export, and packet errors. The feasibility checkpoint preserves two separate-browser runs, the adapter source, and the dependency lockfile. Production uses the same three WASM binaries at Primus revision `15eb8a37d10edbfc63164f2474f2ebb0bd490917`. [Feasibility evidence](checkpoint/feasibility/README.md) · [WASM binaries](public/wasm/)

The prototype handles one frozen manifest of 1–32 receipts and three contributor slots per close. Human sign-off and downstream accounting remain outside the app. The BFV parameters are experimental. The owner and evaluator must remain separate, and the protocol relies on honest contributors and trusted file delivery. [Architecture and security](docs/ARCHITECTURE.md)

[Desktop](docs/screenshots/desktop.png) · [Mobile](docs/screenshots/mobile.png) · [Introduction](docs/screenshots/introduction.png) · [Contributor](docs/screenshots/contributor.png) · [Evaluator](docs/screenshots/evaluator.png) · [Corrected close](docs/screenshots/corrected.png) · [Base receipts](docs/screenshots/base-receipts.png)
