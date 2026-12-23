import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { installRole } from "./roles.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.GAS_GATE_PLAYWRIGHT ??
  "/Users/alamin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright");
const chrome = process.env.GAS_GATE_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const runLabel = process.env.GAS_GATE_RUN ?? "primary";
assert.match(runLabel, /^(primary|repeat)$/);
const transports = new URL(runLabel === "primary" ? "./transport/" : "./transport-repeat/", import.meta.url);
await mkdir(transports, { recursive: true });
const started = performance.now();
const evidence = {
  status: "RUNNING", runLabel,
  startedAtUtc: new Date().toISOString(),
  primusRevision: "15eb8a37d10edbfc63164f2474f2ebb0bd490917",
  environment: { platform: process.platform, arch: process.arch, node: process.version, site: "local file only" },
  wasm: {}, browsers: [], negativeChecks: [], rounds: [], transport: [], runtimeMs: {},
};
const browsers = [];
const phases = ["owner", "contributor", "evaluator"];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

const asset = new Map();
for (const role of phases) {
  const module = await readFile(new URL(role + ".wasm", import.meta.url));
  asset.set(role, module.toString("base64"));
  evidence.wasm[role] = { bytes: module.length, sha256: sha256(module) };
}

async function fileHandoff(name, object) {
  const url = new URL(name + ".json", transports);
  const bytes = JSON.stringify(object);
  await writeFile(url, bytes);
  const restored = await readFile(url);
  assert.equal(restored.toString(), bytes);
  evidence.transport.push({ name, bytes: restored.length, sha256: sha256(restored) });
  return JSON.parse(restored);
}

async function newRole(id, role) {
  const start = performance.now();
  const browser = await chromium.launch({
    executablePath: chrome, headless: true, timeout: 15000,
    args: ["--disable-background-networking", "--disable-component-update", "--disable-sync",
      "--host-resolver-rules=MAP * ~NOTFOUND"],
  });
  browsers.push(browser);
  const session = await browser.newBrowserCDPSession();
  const processInfo = (await session.send("SystemInfo.getProcessInfo")).processInfo;
  const pid = processInfo.find(entry => entry.type === "browser").id;
  const context = await browser.newContext({ offline: true, serviceWorkers: "block" });
  const blockedRequests = [];
  await context.route(/^https?:\/\//, async route => {
    blockedRequests.push(route.request().method());
    await route.abort();
  });
  const page = await context.newPage();
  await page.goto(new URL("./blank.html", import.meta.url).href);
  const roleInfo = await page.evaluate(installRole, { role, wasm: asset.get(role) });
  assert.equal(roleInfo.online, false);
  const common = ["memory", "reserve", "packet_pointer", "packet_length", "__data_end", "__heap_base", "__getrandom_v03_custom"];
  const specific = {
    owner: ["setup_owner", "open_aggregate"],
    contributor: ["seal_report"],
    evaluator: ["pool_reports", "validate_report"],
  };
  for (const required of specific[role]) assert.ok(roleInfo.wasmExports.includes(required));
  for (const exported of roleInfo.wasmExports) {
    assert.ok(common.includes(exported) || specific[role].includes(exported), exported);
  }
  const expectedImports = ["gas_gate.random_fill"];
  assert.deepEqual(roleInfo.wasmImports, expectedImports);
  evidence.browsers.push({
    id, pid, chrome: browser.version(), startupMs: performance.now() - start, blockedRequests, ...roleInfo,
  });
  return page;
}

async function send(page, method, input) {
  const start = performance.now();
  const value = await page.evaluate(
    ({ method, input }) => globalThis.testRole[method](input), { method, input }
  );
  if (method === "seal" || method === "pool" || method === "open") {
    (evidence.runtimeMs.browserCalls ??= []).push({ method, milliseconds: performance.now() - start });
  }
  return value;
}

async function reject(label, operation, pattern) {
  let message;
  try { await operation(); } catch (error) { message = error.message.split("\n")[0]; }
  assert.ok(message, label + " should have been rejected");
  assert.match(message, pattern, label);
  evidence.negativeChecks.push({ label, message });
}

const receipts = Array.from({ length: 32 }, (_, index) => ({
  id: "op-" + String(index).padStart(2, "0"),
  transaction: "synthetic-bundle-" + Math.floor(index / 2),
  logIndex: index % 2,
  success: index !== 19,
  wei: String(index === 0 || index === 31 ? 20_000_000_000_000n :
    index === 1 ? 9_007_199_254_740_993n : BigInt(index) * 917_123_432_111n),
}));
const manifest = { chainId: 11155111, entryPoint: "synthetic-v0.7", paymaster: "synthetic-sponsor", receipts };
const active = new Map();
function reference() {
  const tally = new Map(receipts.map(receipt => [receipt.id, 0]));
  let booked = 0n;
  const lookup = new Map(receipts.map(receipt => [receipt.id, BigInt(receipt.wei)]));
  for (const ids of active.values()) {
    for (const id of ids) {
      tally.set(id, tally.get(id) + 1);
      booked += lookup.get(id);
    }
  }
  const total = receipts.reduce((sum, receipt) => sum + BigInt(receipt.wei), 0n);
  const fees = (predicate, charges) => receipts.filter(receipt => predicate(tally.get(receipt.id)))
    .reduce((sum, receipt) => sum + charges(tally.get(receipt.id)) * lookup.get(receipt.id), 0n);
  return {
    counts: Array.from(tally.values()),
    exceptions: receipts.filter(receipt => tally.get(receipt.id) !== 1)
      .map(({id, wei}) => ({id, count: tally.get(id), wei})),
    gas: {
      chainWei: total.toString(), bookedWei: booked.toString(),
      omittedWei: fees(count => count === 0, () => 1n).toString(),
      excessWei: fees(count => count > 1, count => BigInt(count - 1)).toString(),
      netWei: (booked - total).toString(),
    }
  };
}
const ids = (first, last) => receipts.slice(first, last + 1).map(receipt => receipt.id);
const appA = [...ids(1, 10), receipts[31].id];
const appB = [...ids(11, 20), receipts[31].id];
const appC = ids(21, 30);

try {
  const owner = await newRole("owner", "owner");
  const appPages = new Map();
  for (const id of ["app-a", "app-b", "app-c"]) appPages.set(id, await newRole(id, "contributor"));
  const evaluator = await newRole("evaluator", "evaluator");
  assert.equal(new Set(evidence.browsers.map(browser => browser.pid)).size, 5);
  const setup = await send(owner, "start", manifest);
  evidence.runtimeMs.ownerSetup = setup.wasmMs;
  const publicClose = await fileHandoff("public-close", setup.packet);
  evidence.publicContextBytes = Buffer.from(publicClose.context, "base64").length;
  evidence.publicKeyBytes = Buffer.from(publicClose.publicKey, "base64").length;
  for (const page of [...appPages.values(), evaluator]) await send(page, "install", publicClose);
  if (runLabel === "repeat") {
    const priorDirectory = new URL("./transport/", import.meta.url);
    const previous = name => readFile(new URL(name + ".json", priorDirectory), "utf8").then(JSON.parse);
    const previousClaim = await previous("app-a-r1-report");
    const previousAggregate = await previous("initial-result");
    assert.notEqual(previousClaim.keyDigest, publicClose.keyDigest);
    evidence.freshOwnerKey = { prior: previousClaim.keyDigest, current: publicClose.keyDigest };
    await reject("prior session's actual contributor packet", () => send(evaluator, "accept", previousClaim),
      /foreign or stale close binding/);
    await reject("prior session's actual pooled result", () => send(owner, "open", previousAggregate),
      /foreign or stale close binding/);
  }

  async function prepare(contributor, revision, receiptIds) {
    return send(appPages.get(contributor), "seal", { contributor, revision, receiptIds });
  }
  async function publish(contributor, revision, receiptIds, prepared) {
    const sealed = prepared ?? await prepare(contributor, revision, receiptIds);
    const name = contributor + "-r" + revision;
    const report = await fileHandoff(name + "-report", sealed.report);
    const notice = await fileHandoff(name + "-notice", sealed.notice);
    assert.ok(!("ciphertext" in notice));
    const validateMs = await send(evaluator, "accept", report);
    await send(owner, "acceptNotice", notice);
    active.set(contributor, receiptIds);
    evidence.runtimeMs[name] = { encryption: sealed.wasmMs, importValidation: validateMs };
    return report;
  }
  async function round(label) {
    const aggregate = await send(evaluator, "pool");
    const result = await fileHandoff(label + "-result", aggregate.packet);
    assert.ok(!("counts" in result) && !("exceptions" in result));
    const opened = await send(owner, "open", result);
    const { wasmMs, ...values } = opened;
    const expected = reference();
    assert.deepEqual(values, expected);
    evidence.rounds.push({ label, ...values, matchesIndependentReference: 32,
      revisions: result.snapshot.map(([id, revision]) => [id, revision]),
      evaluatorMs: aggregate.wasmMs, ownerDecryptMs: wasmMs,
      ciphertextBytes: Buffer.from(result.ciphertext, "base64").length });
    return result;
  }

  const firstSeal = await prepare("app-a", 1, appA);
  const repeatSeal = await prepare("app-a", 1, appA);
  assert.notEqual(firstSeal.report.cipherDigest, repeatSeal.report.cipherDigest);
  evidence.freshEncryption = {
    sameInputDifferentCiphertext: true,
    hashes: [firstSeal.report.cipherDigest, repeatSeal.report.cipherDigest]
  };
  const reportA1 = await publish("app-a", 1, appA, firstSeal);
  await publish("app-b", 1, appB);
  await reject("missing third contributor prevents close", () => send(evaluator, "pool"), /missing contributor/);
  await publish("app-c", 1, appC);
  const first = await round("initial");
  assert.equal(evidence.rounds[0].counts[0], 0);
  assert.equal(evidence.rounds[0].counts[31], 2);
  assert.equal(evidence.rounds[0].gas.netWei, "0");
  await reject("evaluator has no owner-open method", () => send(evaluator, "open", first), /not a function/);
  await reject("contributor has no owner-open method", () => send(appPages.get("app-a"), "open", first), /not a function/);
  await reject("duplicate receipt inside a report", () => prepare("app-a", 2, [appA[0], appA[0]]), /unknown or duplicate/);
  await reject("unknown receipt inside a report", () => prepare("app-a", 2, ["unknown"]), /unknown or duplicate/);
  await reject("replayed contributor revision", () => send(evaluator, "accept", reportA1), /stale revision/);
  await reject("skipped contributor revision", () => send(evaluator, "accept", { ...reportA1, revision: 3 }), /nonsequential/);
  await reject("malformed claim schema", () => send(evaluator, "accept", { ...reportA1, unexpected: 1 }), /invalid packet schema/);
  await reject("malformed base64", () => send(evaluator, "accept", { ...reportA1, revision: 2, ciphertext: "%" }), /invalid base64/);
  const truncated = Buffer.from(reportA1.ciphertext, "base64").subarray(0, -1);
  await reject("truncated ciphertext with recomputed transport digest", () => send(evaluator, "accept", {
    ...reportA1, revision: 2, ciphertext: truncated.toString("base64"), cipherDigest: sha256(truncated)
  }), /native rejected validate_report/);
  await reject("mismatched close binding", () => send(evaluator, "accept", {
    ...reportA1, revision: 2, closeId: "00000000-0000-0000-0000-000000000000"
  }), /foreign or stale close binding/);
  await reject("mismatched key binding", () => send(owner, "open", { ...first, keyDigest: "0".repeat(64) }), /foreign or stale close binding/);
  const truncatedResult = Buffer.from(first.ciphertext, "base64").subarray(0, -1);
  await reject("owner rejects truncated aggregate with recomputed digest", () => send(owner, "open", {
    ...first, ciphertext: truncatedResult.toString("base64"), cipherDigest: sha256(truncatedResult)
  }), /native rejected open_aggregate/);
  await reject("result digest mismatch", () => send(owner, "open", {
    ...first, cipherDigest: "0".repeat(64)
  }), /result digest mismatch/);

  await publish("app-c", 2, [receipts[0].id, ...appC, receipts[31].id]);
  await reject("owner rejects genuine older aggregate after revision notice", () => send(owner, "open", first), /stale result/);
  const second = await round("three-claims");
  assert.equal(evidence.rounds[1].counts[0], 1);
  assert.equal(evidence.rounds[1].counts[31], 3);
  await publish("app-b", 2, ids(11, 20));
  await publish("app-c", 3, [receipts[0].id, ...appC]);
  await reject("owner rejects genuine intermediate aggregate after replacements", () => send(owner, "open", second), /stale result/);
  await round("corrected");
  assert.ok(evidence.rounds[2].counts.every(count => count === 1));
  assert.deepEqual(evidence.rounds[2].exceptions, []);
  assert.ok(evidence.browsers.every(browser => browser.blockedRequests.length === 0));
  evidence.status = "PASS";
} catch (error) {
  evidence.status = "FAIL";
  evidence.error = error.stack;
  process.exitCode = 1;
} finally {
  await Promise.allSettled(browsers.map(browser => browser.close()));
  evidence.endedAtUtc = new Date().toISOString();
  evidence.runtimeMs.totalBrowserWall = performance.now() - started;
  const output = new URL(runLabel === "primary" ? "./evidence.json" : "./evidence-repeat.json", import.meta.url);
  await writeFile(output, JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    status: evidence.status, evidence: fileURLToPath(output), error: evidence.error,
    browserPids: evidence.browsers.map(browser => [browser.id, browser.pid]),
    rounds: evidence.rounds.map(({ label, exceptions, gas, evaluatorMs, ownerDecryptMs }) =>
      ({ label, exceptions, gas, evaluatorMs, ownerDecryptMs })),
    negativeChecks: evidence.negativeChecks.length, runtimeMs: evidence.runtimeMs
  }, null, 2));
}
