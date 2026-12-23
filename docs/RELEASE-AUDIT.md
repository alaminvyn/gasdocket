# GasDocket release audit

**Verdict: GO for the scoped Builder submission.** Production verification was performed against the public origin with fresh Chrome profiles. The audit is an internal product and release verification. Formal Builder eligibility remains unresolved.

| Criterion | Internal score | Verified basis |
| --- | ---: | --- |
| Technical complexity and implementation | 8.8/10 | Three distinct WASM role modules built on the pinned Primus BFV revision. Independent contributors encrypt bit vectors, an evaluator adds ciphertexts, and the owner opens only the aggregate. Application logic handles receipt uniqueness, revision replacement, wei accounting and minimized export. |
| Practical feasibility and real-world utility | 8.5/10 | A missing receipt and a duplicate had equal costs, hiding both from the total check. The workflow surfaced both and a correction brought all 32 receipts into balance. Usability beyond the bounded synthetic case and adoption by billing teams remain unverified. |
| Completeness, functionality and UI | 9.0/10 | Production verified the guided and separate-browser workflows at 1440 px and 390 px, a reduced-motion introduction, receipt table, exact inspector, stale-file recovery, and export consistency. Mobile checks used Chromium viewport and touch emulation. |
| Originality and differentiation | 8.4/10 | The product reconciles already-included receipts across private contributor ledgers. Pimlico bills gas from EntryPoint events and Chit privately attributes funding through its paymaster. Neither reviewed workflow establishes this exact cross-ledger close. Market-wide novelty remains unverified. |
| Confidentiality and trust | 6.8/10 | Worker separation and role-specific exports enforce the intended application boundary. Experimental fixture parameters, trusted channels, contributor honesty, output inference, and uncertified remote results constrain the release. |
| Reviewer reproducibility | 9.2/10 | Six local tests, the preserved two-run offline gate, the production test source, the file-exchange guide, and captured state transitions. |

The three Builder criteria average **8.8/10**. These numbers are internal estimates, independent of official scoring or rewards.

## Observed evidence

- [Production test log](production-audit.json) records four passing browser workflows, including separate owner, contributor, and evaluator processes in both desktop and mobile layouts.
- [Local test suite](../tests/reconciliation.test.mjs) checks every count 0–3 in every one of the 32 positions, the 1-receipt boundary, exact BigInt accounting and export, file rejections, and an invalid decrypted count.
- [Offline gate](../checkpoint/feasibility/README.md) records two fresh keys, 192 checked counts and 34 rejection controls. The production audit verified identical SHA-256 values for every shipped WASM binary.
- [Desktop](screenshots/desktop.png), [mobile](screenshots/mobile.png), [intro](screenshots/introduction.png), [contributor](screenshots/contributor.png), [evaluator](screenshots/evaluator.png), and [corrected close](screenshots/corrected.png) are actual production browser captures.
- [Production workspace](https://gasdocket.vercel.app/) and [public source](https://github.com/alaminvyn/gasdocket) are hosted on the existing Vercel Hobby and GitHub accounts. No paid infrastructure was provisioned.

## Remaining limitations

The manifest and all billing assignments are synthetic. GasDocket verifies no live chain evidence and settles no funds. Its crypto parameters are a functional fixture. Broad browser and physical-device coverage, formal cryptographic certification, and actual billing operations remain unverified. See [architecture and trust](ARCHITECTURE.md).

[Chit source](https://github.com/ajanaku1/chit#what-chit-does) · [Pimlico pricing](https://docs.pimlico.io/guides/pricing) · [Pinned Primus source](https://github.com/primus-labs/primus-fhe/tree/15eb8a37d10edbfc63164f2474f2ebb0bd490917)
