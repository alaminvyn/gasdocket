import { validateManifest, MAX_RECEIPTS, slots } from "./model.mjs";

export async function createRole(role, wasmBytes) {
  if (!globalThis.isSecureContext || !globalThis.crypto?.subtle) {
    throw Error("Open GasDocket using HTTPS or a localhost preview to use browser cryptography.");
  }
  const decoder = new TextEncoder();
  const toBytes = (base64) => {
    if (typeof base64 !== "string" || base64.length > 2800) throw new Error("invalid base64 length");
    let bytes;
    try { bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0)); }
    catch { throw new Error("invalid base64"); }
    if (toBase64(bytes) !== base64) throw new Error("noncanonical base64");
    return bytes;
  };
  const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
  const digest = async (bytes) => Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    byte => byte.toString(16).padStart(2, "0")
  ).join("");
  const digestObject = (value) => digest(decoder.encode(JSON.stringify(value)));
  const isDigest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  const roster = slots.map(slot => slot.id);
  const records = new Map();
  let session;
  let instance;
  const start = performance.now();
  const loaded = await WebAssembly.instantiate(wasmBytes, {
    gas_gate: {
      random_fill(pointer, length) {
        crypto.getRandomValues(new Uint8Array(instance.exports.memory.buffer, pointer, length));
      }
    }
  });
  instance = loaded.instance;
  const instantiateMs = performance.now() - start;
  const api = instance.exports;
  const pack = (...parts) => {
    const bytes = new Uint8Array(parts.reduce((size, part) => size + 4 + part.length, 0));
    const view = new DataView(bytes.buffer);
    let offset = 0;
    for (const part of parts) {
      view.setUint32(offset, part.length, true);
      bytes.set(part, offset + 4);
      offset += 4 + part.length;
    }
    return bytes;
  };
  const unpack = (bytes, count) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 0;
    const items = [];
    for (let index = 0; index < count; index++) {
      const size = view.getUint32(offset, true);
      offset += 4;
      if (offset + size > bytes.length || size === 0) throw new Error("bad native packet");
      items.push(bytes.slice(offset, offset + size));
      offset += size;
    }
    if (offset !== bytes.length) throw new Error("bad native packet size");
    return items;
  };
  const call = (name, input) => {
    if (typeof api[name] !== "function") throw new Error("role has no " + name);
    const started = performance.now();
    const pointer = api.reserve(input.length);
    if (!pointer) throw new Error("native packet too large");
    new Uint8Array(api.memory.buffer, pointer, input.length).set(input);
    if (api[name]() !== 1) throw new Error("native rejected " + name);
    const bytes = new Uint8Array(api.memory.buffer, api.packet_pointer(), api.packet_length()).slice();
    return { bytes, wasmMs: performance.now() - started };
  };
  const fields = (packet, names) => {
    if (!packet || Array.isArray(packet) || typeof packet !== "object" ||
        Object.keys(packet).sort().join("|") !== [...names].sort().join("|")) {
      throw new Error("invalid packet schema");
    }
  };
  const tagFields = ["closeId", "manifestDigest", "keyDigest"];
  const tags = () => ({
    closeId: session.closeId, manifestDigest: session.manifestDigest, keyDigest: session.keyDigest
  });
  const assertBound = packet => {
    if (!session || tagFields.some(field => packet[field] !== session[field])) {
      throw new Error("foreign or stale close binding");
    }
  };
  const claimMetadata = packet => {
    assertBound(packet);
    if (!roster.includes(packet.contributor) || !Number.isSafeInteger(packet.revision) ||
        packet.revision < 1 || packet.revision > 999999 || !isDigest(packet.cipherDigest)) throw new Error("invalid report metadata");
  };
  const expectNext = packet => {
    const current = records.get(packet.contributor)?.revision ?? 0;
    if (packet.revision <= current) throw new Error("stale revision");
    if (packet.revision !== current + 1) throw new Error("nonsequential revision");
  };
  const snapshot = () => roster.map(id => {
    const row = records.get(id);
    if (!row) throw new Error("missing contributor");
    return [id, row.revision, row.cipherDigest];
  });

  const imports = async packet => {
    if (session) throw new Error("close already installed");
    fields(packet, ["type", ...tagFields, "manifest", "context", "publicKey"]);
    const manifest = validateManifest(packet.manifest);
    if (packet.type !== "public-close-v1" || !/^[a-f0-9-]{36}$/.test(packet.closeId) ||
        await digestObject(manifest) !== packet.manifestDigest ||
        await digest(toBytes(packet.publicKey)) !== packet.keyDigest) {
      throw new Error("bad public close");
    }
    toBytes(packet.context);
    session = { ...structuredClone(packet), manifest };
  };

  const validatePool = async packet => {
    fields(packet, ["type", ...tagFields, "snapshot", "ciphertext", "cipherDigest"]);
    assertBound(packet);
    if (packet.type !== "result-v1") throw new Error("bad result");
    if (JSON.stringify(packet.snapshot) !== JSON.stringify(snapshot())) throw new Error("stale result");
    const ciphertext = toBytes(packet.ciphertext);
    if (await digest(ciphertext) !== packet.cipherDigest) throw new Error("result digest mismatch");
    return ciphertext;
  };

  const owner = {
    async start(manifest) {
      if (session) throw new Error("This owner already has an active close.");
      manifest = validateManifest(manifest);
      const { bytes, wasmMs } = call("setup_owner", new Uint8Array());
      const [context, publicKey] = unpack(bytes, 2);
      session = {
        type: "public-close-v1", closeId: crypto.randomUUID(), manifest,
        manifestDigest: await digestObject(manifest), keyDigest: await digest(publicKey),
        context: toBase64(context), publicKey: toBase64(publicKey)
      };
      return { packet: session, wasmMs };
    },
    acceptNotice(packet) {
      fields(packet, ["type", ...tagFields, "contributor", "revision", "cipherDigest"]);
      if (packet.type !== "revision-notice-v1") throw new Error("bad revision notice");
      claimMetadata(packet);
      expectNext(packet);
      records.set(packet.contributor, structuredClone(packet));
    },
    async inspect(packet) {
      await validatePool(packet);
    },
    async open(packet) {
      const ciphertext = await validatePool(packet);
      const { bytes, wasmMs } = call("open_aggregate", ciphertext);
      const length = session.manifest.receipts.length;
      if (bytes.length !== MAX_RECEIPTS || bytes.slice(length).some(Boolean)) {
        throw Error("Decrypted result has data outside the frozen manifest.");
      }
      let total = 0n;
      let booked = 0n;
      let omitted = 0n;
      let excess = 0n;
      const exceptions = [];
      for (let index = 0; index < length; index++) {
        const receipt = session.manifest.receipts[index];
        const amount = BigInt(receipt.wei);
        const count = bytes[index];
        total += amount;
        booked += BigInt(count) * amount;
        if (count === 0) omitted += amount;
        if (count > 1) excess += BigInt(count - 1) * amount;
        if (count !== 1) exceptions.push({ id: receipt.id, count, wei: receipt.wei });
      }
      return {
        wasmMs, counts: Array.from(bytes.slice(0, length)), exceptions,
        gas: {
          chainWei: String(total), bookedWei: String(booked),
          omittedWei: String(omitted), excessWei: String(excess), netWei: String(booked - total)
        }
      };
    }
  };

  const contributor = {
    install: imports,
    async seal({ contributor, revision, receiptIds }) {
      if (!session || !roster.includes(contributor) || !Number.isSafeInteger(revision) || revision < 1 || revision > 999999) {
        throw new Error("invalid draft");
      }
      const declared = new Set(receiptIds);
      const flags = new Uint8Array(MAX_RECEIPTS);
      session.manifest.receipts.forEach((row, index) => { flags[index] = Number(declared.has(row.id)); });
      if (declared.size !== receiptIds.length || flags.reduce((a,b) => a + b, 0) !== declared.size) {
        throw new Error("unknown or duplicate receipt");
      }
      const { bytes, wasmMs } = call("seal_report", pack(toBytes(session.context), toBytes(session.publicKey), flags));
      const metadata = { ...tags(), contributor, revision, cipherDigest: await digest(bytes) };
      return {
        report: { type: "claim-v1", ...metadata, ciphertext: toBase64(bytes) },
        notice: { type: "revision-notice-v1", ...metadata }, wasmMs
      };
    }
  };

  const evaluator = {
    install: imports,
    async accept(packet) {
      fields(packet, ["type", ...tagFields, "contributor", "revision", "cipherDigest", "ciphertext"]);
      if (packet.type !== "claim-v1") throw new Error("bad claim");
      claimMetadata(packet);
      expectNext(packet);
      const ciphertext = toBytes(packet.ciphertext);
      if (await digest(ciphertext) !== packet.cipherDigest) throw new Error("report digest mismatch");
      const { wasmMs } = call("validate_report", pack(toBytes(session.context), ciphertext));
      records.set(packet.contributor, structuredClone(packet));
      return wasmMs;
    },
    async pool() {
      const active = snapshot();
      const chosen = roster.map(id => toBytes(records.get(id).ciphertext));
      const { bytes, wasmMs } = call("pool_reports", pack(toBytes(session.context), ...chosen));
      return {
        packet: { type: "result-v1", ...tags(), snapshot: active, ciphertext: toBase64(bytes), cipherDigest: await digest(bytes) },
        wasmMs
      };
    }
  };
  const actions = { owner, contributor, evaluator }[role];
  if (!actions) throw Error("Unknown browser role.");
  return {
    actions, role, instantiateMs,
    wasmExports: WebAssembly.Module.exports(loaded.module).map(record => record.name),
    wasmImports: WebAssembly.Module.imports(loaded.module).map(record => record.module + "." + record.name),
    roleMethods: Object.keys(actions)
  };
}
