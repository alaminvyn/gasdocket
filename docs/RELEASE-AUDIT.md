# GasDocket v1.0.2 release audit

**CONDITIONAL GO for Builder submission.** The scoped prototype is ready for review. Formal eligibility for an FHE-only Builder entry still needs organizer confirmation. These scores reflect the finished release and observed evidence.

| Criterion | Score | Basis |
| --- | ---: | --- |
| Technical complexity | 9.0/10 | Three role-specific WASM modules, independent encryption, ciphertext aggregation, owner-only opening, digest-bound revision replacement, stale-pool invalidation, and exact wei reconciliation. |
| Practical feasibility and utility | 8.8/10 | Equal-cost exceptions are caught at receipt level. Corrected counts, filters, readiness, and a minimized export support a reviewer handoff. Historical Base inputs improve realism. Live accounting adoption and scale remain untested. |
| Completeness, functionality, and UI | 9.1/10 | Seven state-driven milestones, guided and separate-browser flows, exact totals, resolved receipt comparisons, and an explicit human sign-off handoff. Desktop and mobile-width Chrome were tested. |
| Originality | 8.5/10 | The workflow reconciles existing sponsored operations across private ledgers. Pimlico bills sponsorship costs and Chit privately attributes sponsorship through its paymaster settlement workflow. The comparison establishes differentiation from those workflows. [Pimlico](https://docs.pimlico.io/guides/pricing) · [Chit](https://github.com/ajanaku1/chit#what-chit-does) |
| Genuine Primus integration | 9.2/10 | The evaluator performs two real Primus BFV ciphertext additions over three independently encrypted vectors. The application needs the resulting counts to identify omissions and duplicates. The audited role WASM hashes match v1.0.1. [Pinned dependency](https://github.com/primus-labs/primus-fhe/tree/15eb8a37d10edbfc63164f2474f2ebb0bd490917) |
| Security and confidentiality | 6.8/10 | Role-specific modules and file handoffs keep individual reports out of the owner workflow. Experimental parameters, trust in submitters and delivery, inference across results, and unverified remote computation limit assurance. |
| Reviewer reproducibility | 9.3/10 | Two public guided examples, documented separate-browser transfers, eight local tests, five production browser workflows, preserved offline gate, and a three-page PDF. |

The first three criteria average **8.97/10**, up from **8.8/10** in the previous internal review. The strongest improvement is the revised close lifecycle. A replacement can reopen a previously reviewed or sign-off-ready close, and the owner can show exactly which receipt counts moved.

## Verified results

- The default close detected one missing and one duplicate receipt at **20,000,000,000,000 wei each**, with a **0 wei** net difference. Beacon revision 2 changed counts from **0 → 1** and **2 → 1**. After review, all **32/32** receipts were ready for human sign-off. [Original desktop capture](screenshots/desktop.png) · [Corrected close](screenshots/corrected.png)
- Five production browser workflows cover guided desktop and mobile, separate-browser desktop and mobile, and the historical Base fixture. The five-browser tests cleared review at revision 2, rejected the old pool, and cleared sign-off readiness when revision 3 arrived. The exports and all tested viewport widths passed. [Production audit](production-audit.json)
- The Base fixture comprises three historical EntryPoint v0.7 events totaling **5,631,246,888,776 wei**. Its synthetic assignments produced **−591,071,252,808 wei** net, followed by **3/3** matches and **0 wei** net after correction. [Base provenance and source receipts](BASE-RECEIPTS.md)
- Eight local tests cover every count 0–3 at all 32 positions, exact arithmetic, role and file checks, the close lifecycle, and independent Base log decoding. The original two-run feasibility gate checked 192 counts and 34 rejection controls. Its binaries, dependency lock, and original production evidence remain preserved. [Local tests](../tests/reconciliation.test.mjs) · [Offline gate](../checkpoint/feasibility/README.md) · [v1.0.1 audit](https://github.com/alaminvyn/gasdocket/blob/v1.0.1/docs/production-audit.json)

## Remaining limits

One frozen manifest, 1–32 receipts, and three contributor slots are supported. Billing assignments are synthetic. The historical event check was performed at collection through a public RPC and carries no Primus attestation. The current origin and delivery channels must be trusted. The in-memory owner key is lost when the tab closes. A party with auxiliary knowledge or multiple pooled outputs may infer assignments. Coverage is Chromium with mobile viewport emulation. Human approval, production accounting, and settlement remain outside the app. [Trust boundaries](ARCHITECTURE.md)

[Production](https://gasdocket.vercel.app/) · [Reviewer guide](https://gasdocket.vercel.app/review.html) · [Submission PDF](../output/pdf/GasDocket.pdf)
