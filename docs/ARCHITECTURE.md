# GasDocket architecture and trust

## Workflow and evidence

One frozen manifest lists 1–32 ERC-4337 operation receipts. Receipt IDs and the transaction hash/log index pair must be unique. Several operations may share a bundle transaction. The default synthetic fixture includes a reverted operation with a recorded gas cost. A second, checked-in Base fixture contains three historical events checked against transaction receipt logs at collection. All example billing assignments are synthetic. Each declared wei amount stays a canonical decimal string until parsed as a BigInt. The runtime loads a local manifest and accepts only the shipped Base fixture for historical provenance. [Base fixture evidence](BASE-RECEIPTS.md)

1. The owner worker generates the BFV key pair and keeps its secret key in memory. The public setup contains the canonical manifest, close UUID, public context and key, and SHA-256 binding digests.
2. A contributor selects its own booked operations and encrypts a 32-coefficient vector with the public key. Unused positions are zero. It sends a ciphertext report to the evaluator and a separate digest-and-revision notice to the owner.
3. The evaluator checks required slots, close and manifest binding, key digest, monotonically consecutive revisions, packet shape, base64 encoding and digest. Primus imports the ciphertext at the pinned context. The evaluator computes two BFV ciphertext additions across three input vectors and sends the result with the ordered revision snapshot to the owner.
4. The owner checks the imported pool against its independently delivered revision notices. An import confirms file and revision consistency. The owner then decrypts locally. The decoder rejects BFV plaintext coefficients outside 0–3 and nonzero padding. With receipt cost (g_i) and pooled count (c_i), gross omissions equal the sum of (g_i) where (c_i=0), and overbookings equal the sum of (g_i(c_i-1)) where (c_i>1). Net difference equals overbookings minus omissions.
5. The owner marks the result reviewed. A close with every count at one can then be prepared for human sign-off. A valid replacement notice clears the active pool, review and sign-off readiness. The prior counts stay labeled as historical. The evaluator also clears its prior pool upon accepting a replacement report.
6. The shareable result exposes exact baseline and current totals and the number of matched, missing, and multiply reported receipts. It omits receipt IDs, per-receipt counts, assignments, contributor labels, keys, and ciphertexts. Human sign-off occurs outside the app.

The built-in assignments are public synthetic fixtures. For the guided run, the demo controller sends each of three contributor workers only its fixture assignments. The guided run uses the exact role WASM modules in five browser workers. The separate-browser path sends JSON files between individual app instances. Both exercise the same application protocol.

## Primus dependency

The code pins [Primus FHE revision 15eb8a3](https://github.com/primus-labs/primus-fhe/tree/15eb8a37d10edbfc63164f2474f2ebb0bd490917). The base fixture has 32 BFV coefficients, a plaintext modulus of 65,537 and two ciphertext moduli. The three role modules expose disjoint owner setup/open, contributor seal, and evaluator validate/add functions. Their public transport uses the crate’s checked public context, public key and ciphertext serialization. The owner module generates fresh keys with browser Web Crypto. Each contributor uses independent Web Crypto randomness. The evaluator also provides the runtime entropy hook for library initialization, without key-generation or decryption entry points.

This operation is essential because the evaluator adds confidential ownership vectors without opening any one contributor’s report. Exact fee arithmetic is computed by the owner after decryption. It uses the frozen native-gas wei amounts and does not rely on BFV for 256-bit accounting.

## Trust model

- **Experimental fixture.** The bundled Primus parameters serve functional testing with synthetic records. Production confidentiality, audited security, and production failure rates are outside this release.
- **Delivery.** The owner and evaluator trust the identity and integrity of the channel used to exchange files. Close IDs, hashes, and revision numbers are consistency controls. They do not authenticate a sender or a financial statement.
- **Role separation.** Keep individual ciphertexts away from the owner. An owner who obtains one, including through collusion with the evaluator, can decrypt it. A browser or application origin can access the role data it serves or handles.
- **Contributor honesty.** The contributor UI accepts binary values, but the evaluator cannot prove that submitted ciphertexts encrypt binary, complete, or truthful inputs. The aggregate range or output checksum does not establish contributor truth.
- **Evaluation integrity.** The remote evaluator can return an incorrect but structurally valid ciphertext. No zero-knowledge proof, remote attestation, or independent cryptographic certification of aggregation is included. The synthetic reviewer reproduces results from known inputs and a separate plaintext reference.
- **Output leakage.** Counts disclose gaps and overlaps per receipt. Comparing revisions, knowing one contributor’s report, or observing a single-party correction may narrow attribution. The default aggregate report is minimized. Aggregate counts alone never identify which contributor made an error.
- **Recovery.** Secret keys and result history live in the current owner tab. Closing, reloading, or ending the session loses the key. Freeze the same manifest in a fresh close, distribute a new public setup, and collect freshly encrypted reports and notices. A downloaded summary is readable but is not a recoverable secret-key backup.
