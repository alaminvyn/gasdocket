# Original offline BFV gate

This checkpoint preserves the adapter source, lockfile, browser harness, passing evidence JSON from two owner key sessions, and their synthetic file handoffs. The built artifacts are in [public/wasm](../../public/wasm). Checkpoint `aaff0f1` records the gate before product work.

The public Primus library is pinned in `PRIMUS_REVISION`. The original run built all three WASM roles with Rust 1.100.1 and the `wasm32-unknown-unknown` target using Cargo’s offline and locked mode after staging public dependencies.

## Rebuild the three role modules

With Rust 1.100.1 and the WASM target installed, run from this directory.

```sh
git clone https://github.com/primus-labs/primus-fhe.git primus-fhe
git -C primus-fhe checkout --detach "$(cat PRIMUS_REVISION)"
cargo fetch --locked
for role in owner contributor evaluator; do
  cargo build --offline --locked --release --target wasm32-unknown-unknown --features "$role"
  cp target/wasm32-unknown-unknown/release/gasdocket_gate.wasm "$role.wasm"
done
shasum -a 256 owner.wasm contributor.wasm evaluator.wasm
```

To replay the original gate without replacing its evidence, copy `blank.html`, `roles.mjs`, `gate.mjs`, and the three published WASM files to a fresh temporary directory. Run `node gate.mjs` there. Optionally run `GAS_GATE_RUN=repeat node gate.mjs` next. The harness accepts `GAS_GATE_PLAYWRIGHT` and `GAS_GATE_CHROME` paths. The product audit uses a separate browser script documented in the repository README.
