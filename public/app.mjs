import { actor } from './session.mjs';
import { slots, makeExample, exampleClaims, validateManifest, readFilePacket, makeSummary, formatWei, formatEth } from './model.mjs';
import { animateHero, wireIntro } from './intro.mjs';

const url = new URL(location.href);
const role = ['contributor', 'evaluator'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : 'owner';
const root = document.querySelector('#workspace');
const esc = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const state = {
  manifest: makeExample(), setup: null, selected: 0, busy: false, phase: '', error: '', message: '',
  accept: new Map(), snapshot: [], results: [], angle: 0, demo: null,
  slot: slots.some(item => item.id === url.searchParams.get('slot')) ? url.searchParams.get('slot') : 'app-a',
  revision: 1, receiptIds: new Set(), prepared: null, actor: null, timing: null, pendingManifestName: '',
};
const recent = () => state.results.at(-1);
const gist = id => esc(id.slice(0, 14) + '…' + id.slice(-6));
const statusText = count => count === undefined ? 'Awaiting close' : count === 0 ? 'Missing' :
  count === 1 ? 'Matched' : count === 2 ? 'Duplicate' : 'Multiple claims';
const statusClass = count => count === undefined ? 'pending' : count === 0 ? 'missing' : count === 1 ? 'matched' : 'duplicate';
const timeText = time => time < 0.1 ? '< 0.1 ms' : time.toFixed(1) + ' ms';

for (const link of document.querySelectorAll('#roles a')) {
  if (link.dataset.role === role) link.setAttribute('aria-current', 'page');
}

function action(name, label, style = 'secondary', disabled = false) {
  return `<button type="button" id="action-${name}" data-action="${name}" class="button ${style}" ${disabled || state.busy ? 'disabled' : ''}>${label}</button>`;
}
function file(name, label, style = 'secondary', disabled = false) {
  return `<label class="button file ${style} ${disabled || state.busy ? 'disabled' : ''}">
    <span>${label}</span><input type="file" id="input-${name}" data-file="${name}" accept=".json,application/json" aria-label="${label}" ${disabled || state.busy ? 'disabled' : ''}>
  </label>`;
}
function download(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], {type: 'application/json'}));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function announce() {
  if (state.busy) return `<div class="notice working" role="status"><span class="spinner"></span>${esc(state.phase)}</div>`;
  if (state.error) return `<div class="notice error" role="alert">${esc(state.error)}</div>`;
  if (state.message) return `<div class="notice success" role="status">${esc(state.message)}</div>`;
  return '<div class="notice-empty"></div>';
}
function phase(text) {
  state.phase = text;
  const active = document.querySelector('.notice.working');
  if (active) active.innerHTML = '<span class="spinner"></span>' + esc(text);
}
function actorLabel(id) {
  return slots.find(item => item.id === id)?.name ?? id;
}
function readyCount() {
  return state.accept.size;
}
function revisionRows() {
  return slots.map(slot => {
    const stamp = state.accept.get(slot.id);
    return `<div class="party">
      <span class="party-icon ${slot.color}">${slot.name[0]}</span>
      <div><strong>${slot.name}</strong><span>${role === 'owner' ? 'Contributor notice' : 'Encrypted report'}</span></div>
      <span class="revision ${stamp ? 'received' : ''}">${stamp ? 'Revision ' + stamp.revision : 'Awaiting file'}</span>
    </div>`;
  }).join('');
}
function activeMeta() {
  const m = state.setup?.manifest ?? state.manifest;
  return `<div class="scope-line"><span>${m.receipts.length} receipts</span><span>Synthetic records</span>${
    state.setup ? `<span class="mono">Close ${esc(state.setup.closeId.slice(0, 8))}</span>` : ''
  }</div>`;
}
function stageNames() {
  const ready = readyCount() === 3;
  const evaluated = Boolean(recent() || state.prepared);
  return `<div class="flow" aria-label="Cryptographic workflow status">
    <span class="${state.setup ? 'done' : ''}"><i></i> Public setup</span>
    <b aria-hidden="true"></b><span class="${ready ? 'done' : ''}"><i></i> Three reports</span>
    <b aria-hidden="true"></b><span class="${evaluated ? 'done' : ''}"><i></i> Ciphertext pool</span>
    <b aria-hidden="true"></b><span class="${recent() ? 'done' : ''}"><i></i> Owner opens</span>
  </div>`;
}
function homeHero() {
  return `<section class="hero"><div class="container hero-grid">
    <div class="hero-copy">
      <div class="eyebrow"><span class="signal"></span> Confidential ERC-4337 reconciliation</div>
      <h1>Close the books.<br><em>Keep the records private.</em></h1>
      <p>Find missing and duplicate sponsorship charges across three billing reports, even when the invoice total balances.</p>
      <div class="actions">${action('demo-start', 'Run guided close <span aria-hidden="true">→</span>', 'primary')}
        <a class="button ghost" href="#start-options">Start a separate-browser close</a></div>
    </div>
    <div class="hero-visual"><canvas id="hero-canvas" width="670" height="440" aria-hidden="true"></canvas></div>
  </div></section>`;
}
function ownerPage() {
  const current = recent();
  if (!state.setup) return homeHero() + `<section class="container section start-area" id="start-options">
    ${announce()}
    <div class="split launch-options">
      <section>
        <p class="eyebrow">Reviewer scenario</p>
        <h2>A balanced total can hide two errors.</h2>
        <p>The guided close uses real Primus encryption in separate workers. Open the result, then run a corrected report and compare the two closes.</p>
        ${action('demo-start-alt', 'Run guided close', 'secondary')}
      </section>
      <section class="start-steps">
        <p class="eyebrow">Separate-browser workflow</p>
        <h2>Freeze a receipt manifest.</h2>
        <p>Start with the example or load your own synthetic receipt JSON. Keep this owner tab open while contributors and the evaluator exchange their files.</p>
        ${activeMeta()}
        <div class="actions">${action('manual-start', 'Create encrypted close', 'dark')}
          ${file('manifest', 'Load synthetic manifest')}</div>
      </section>
    </div>
  </section>`;
  return `<section class="work-head"><div class="container work-inner">
    <div>
      <p class="eyebrow"><span class="signal"></span> ${state.demo ? 'Guided close' : 'Close Studio'}</p>
      <h1>${esc(state.manifest.name)}</h1>
      <p>${state.demo ? 'A matched invoice can still conceal missing and duplicate charges.' : 'Collect revision notices here. The evaluator collects the encrypted reports separately.'}</p>
      ${activeMeta()}
    </div>
    <div class="head-actions">
      ${state.demo ? (state.results.length < 2 ? (current ? action('demo-correct', 'Apply Beacon correction <span aria-hidden="true">→</span>', 'primary') : action('demo-resume', 'Resume guided close', 'primary')) : '') :
        action('download-setup', 'Export public setup', 'ghost')}
      ${action('reset', 'New close', 'ghost compact')}
    </div>
  </div></section>
  <section class="container section active-studio">
    ${announce()} ${stageNames()}
    ${current ? totals(current) : ''}
    <div class="workspace-grid">
      <section class="explorer">
        <div class="section-head">
          <div><p class="eyebrow">Frozen manifest</p><h2>Operation receipts</h2></div>
          <span class="mono small">${state.manifest.receipts.length} indexed</span>
        </div>
        ${receiptMap(state.manifest, current)}
      </section>
      <aside class="side">
        <section class="surface side-section">
          <h2>Contributor revisions</h2>
          ${revisionRows()}
          ${state.demo ? '<p class="subtle">Guided reports were encrypted in three independent workers.</p>' :
            `<div class="actions file-stack">${file('notice', 'Import revision notice')}${file('result', 'Import encrypted result', 'dark', readyCount() < 3)}</div>`}
        </section>
        <section class="surface side-section">
          <h2>Close history</h2>
          ${history()}
        </section>
      </aside>
    </div>
  </section>`;
}
function totals(result) {
  const cards = [
    ['Unbooked gas', result.gas.omittedWei, 'missing'],
    ['Overbooked gas', result.gas.excessWei, 'duplicate'],
    ['Net difference', result.gas.netWei, 'net'],
  ];
  const matching = result.counts.length - result.exceptions.length;
  return `<section class="totals" aria-label="Reconciliation totals">
    <div class="totals-heading">
      <div><p class="eyebrow">Owner-decrypted result</p><h2>${result.exceptions.length ? 'Exceptions found' : 'Close reconciled'}</h2></div>
      <span class="mono small">${matching}/${result.counts.length} receipts matched</span>
    </div>
    <div class="total-strip">${cards.map(([label, value, kind]) => `<div class="total-value ${kind}"><span>${label}</span><strong>${esc(formatEth(value))}</strong><small>${esc(formatWei(value))} wei</small></div>`).join('')}</div>
  </section>`;
}
function receiptMap(manifest, result) {
  const selected = manifest.receipts[state.selected] ?? manifest.receipts[0];
  const index = manifest.receipts.indexOf(selected);
  const count = result?.counts[index];
  const firstCount = state.results.length > 1 ? state.results[0].counts[index] : undefined;
  return `<div class="legend"><span><i class="matched"></i> Matched</span><span><i class="missing"></i> Missing</span><span><i class="duplicate"></i> Multiple claims</span>${!result ? '<span><i class="pending"></i> Pending</span>' : ''}</div>
    <div class="receipt-map" aria-label="Receipt map">${manifest.receipts.map((row, i) => `<button type="button" id="receipt-${i}" data-receipt="${i}" aria-pressed="${state.selected === i}" class="receipt ${statusClass(result?.counts[i])}"
       aria-label="${esc(row.id)}, ${statusText(result?.counts[i])}"><span>${String(i).padStart(2, '0')}</span><i></i></button>`).join('')}</div>
    <div class="inspector">
      <div><p class="eyebrow">Selected receipt</p><h3>${esc(selected.id)}</h3>${firstCount === undefined ? '' :
        `<p class="subtle">${statusText(firstCount)} → ${statusText(count)}</p>`}</div>
      <dl><div><dt>Exact gas cost</dt><dd class="mono">${esc(formatWei(selected.wei))} wei</dd></div>
      <div><dt>Billing claims</dt><dd class="${statusClass(count)}">${count === undefined ? 'Awaiting result' : count + ' · ' + statusText(count)}</dd></div>
      <div><dt>Execution</dt><dd>${selected.success ? 'Succeeded' : 'Reverted · gas recorded'}</dd></div>
      <div><dt>Receipt locator</dt><dd class="mono" title="${esc(selected.transaction)}">${gist(selected.transaction)} / ${selected.logIndex}</dd></div></dl>
    </div>
    <details id="receipt-table"><summary>View all receipts as a table</summary>
    <div class="table-scroll"><table><thead><tr><th scope="col">Receipt</th><th scope="col">Gas cost (wei)</th><th scope="col">Execution</th><th scope="col">Claims</th></tr></thead>
    <tbody>${manifest.receipts.map((row, i) => `<tr><th scope="row">${esc(row.id)}</th><td class="mono">${esc(formatWei(row.wei))}</td><td>${row.success ? 'Success' : 'Reverted'}</td><td>${result ? result.counts[i] + ' · ' + statusText(result.counts[i]) : 'Pending'}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function history() {
  if (!recent()) return '<p class="subtle">A close appears after the owner opens the pooled result.</p>';
  return `<ol class="timeline">${state.results.map((result, index) => `<li><strong>${index === 0 ? 'Original close' : 'Corrected close' + (index > 1 ? ' ' + index : '')}</strong>
    <span>${result.exceptions.length} ${result.exceptions.length === 1 ? 'exception' : 'exceptions'} · net ${esc(formatWei(result.gas.netWei))} wei</span>
    <span class="mono">${result.revisions.map(([id, revision]) => actorLabel(id) + ' r' + revision).join(' / ')}</span></li>`).join('')}</ol>
  ${currentDelta()}
  ${action('download-summary', 'Export summary', 'secondary')}
  <p class="subtle">The summary shares pooled totals and counts. An exception does not identify its contributor.</p>`;
}
function currentDelta() {
  if (state.results.length < 2) return '';
  const delta = state.results[0].exceptions.length - recent().exceptions.length;
  const text = delta > 0 ? delta + ' fewer exceptions than the original close' :
    delta < 0 ? (-delta) + ' more exceptions than the original close' : 'Same number of exceptions as the original close';
  return `<p class="delta-note">${text}</p>`;
}
function roleHead(label, name, description) {
  return `<section class="work-head role-head"><div class="container work-inner">
    <div><p class="eyebrow"><span class="signal"></span> ${label}</p><h1>${name}</h1><p>${description}</p>
    ${state.setup ? activeMeta() : ''}</div>
    ${state.setup ? `<div class="head-actions">${action('reset', 'Clear workspace', 'ghost compact')}</div>` : ''}
  </div></section>`;
}
function contributorPage() {
  const header = roleHead('Contributor workspace', 'Prepare a private report',
    'Select only the operations your own ledger booked. Encrypt the assignments with the close owner’s public key.');
  if (!state.setup) return header + `<section class="container section entrance">${announce()}
    <h2>Import the public setup</h2><p>The owner sends a frozen manifest and public key. Your receipt selections stay in this browser.</p>
    ${file('setup', 'Import public setup', 'dark')}
    <p class="subtle">This workspace accepts synthetic records only.</p></section>`;
  return header + `<section class="container section">
    ${announce()}
    <div class="workspace-grid contributor-grid">
      <section class="surface assignment">
        <div class="section-head"><div><p class="eyebrow">Authorized manifest</p><h2>Billing assignments</h2></div>
          <span class="mono small" id="selection-count">${state.receiptIds.size} selected</span></div>
        <div class="table-scroll assignments"><table><thead><tr><th scope="col">Booked</th><th scope="col">Receipt</th><th scope="col">Gas cost (wei)</th><th scope="col">Execution</th></tr></thead>
        <tbody>${state.setup.manifest.receipts.map((row,i) => `<tr><td><input type="checkbox" aria-label="Booked ${esc(row.id)}" data-claim="${i}" ${state.receiptIds.has(row.id) ? 'checked' : ''} ${state.busy ? 'disabled' : ''}></td><th scope="row">${esc(row.id)}</th>
          <td class="mono">${esc(formatWei(row.wei))}</td><td>${row.success ? 'Success' : 'Reverted'}</td></tr>`).join('')}</tbody></table></div>
      </section>
      <aside class="side">
        <section class="surface side-section">
          <h2>Report details</h2>
          <label class="field">Contributor slot<select id="contributor-slot" ${state.busy ? 'disabled' : ''}>${slots.map(slot => `<option value="${slot.id}" ${slot.id === state.slot ? 'selected' : ''}>${slot.name}</option>`).join('')}</select></label>
          <label class="field">Revision<input id="report-revision" type="number" value="${state.revision}" min="1" max="999999" step="1" inputmode="numeric" ${state.busy ? 'disabled' : ''}></label>
          ${JSON.stringify(state.setup.manifest) === JSON.stringify(makeExample()) ?
            `<div class="actions file-stack">${action('sample-original', 'Load example assignments')}${state.slot === 'app-b' ? action('sample-correction', 'Load Beacon correction') : ''}</div>` : ''}
          ${action('contributor-encrypt', 'Encrypt report', 'dark')}
          <p class="subtle">Keep one file per revision. Increment the revision when replacing an accepted report.</p>
        </section>
        <section class="surface side-section">
          <h2>Share files</h2>
          ${state.prepared ?
            `<p class="subtle">Primus encrypted ${esc(actorLabel(state.prepared.report.contributor))} revision ${state.prepared.report.revision} in ${esc(timeText(state.prepared.wasmMs))}.</p>
              <div class="actions file-stack">${action('download-report', 'Report · for evaluator', 'dark')}${action('download-notice', 'Notice · for owner')}</div>` :
            '<p class="subtle">Encrypt a report to generate a ciphertext file and a separate revision notice.</p>'}
          <p class="subtle">Send the owner the notice only. The owner holds the key and could open any individual ciphertext they obtain.</p>
        </section>
      </aside>
    </div>
  </section>`;
}
function evaluatorPage() {
  const header = roleHead('Independent evaluator', 'Pool encrypted reports',
    'Check one current ciphertext per contributor and return an encrypted count vector to the owner.');
  if (!state.setup) return header + `<section class="container section entrance">${announce()}
    <h2>Import the public setup</h2><p>Ask the owner for the same public setup file sent to the contributors.</p>
    ${file('setup', 'Import public setup', 'dark')}</section>`;
  return header + `<section class="container section">
    ${announce()} ${stageNames()}
    <div class="workspace-grid evaluator-grid">
      <section class="surface side-section">
        <div class="section-head"><div><p class="eyebrow">Ciphertext inbox</p><h2>Contributor reports</h2></div>
          <span class="mono small">${readyCount()}/3 ready</span></div>
        ${revisionRows()}
        <div class="actions">${file('report', 'Import encrypted report')}${action('pool', 'Aggregate ciphertext', 'dark', readyCount() !== 3)}</div>
        <p class="subtle">A newer revision replaces the prior ciphertext in its slot. An accepted revision clears any previous result here.</p>
      </section>
      <aside class="surface side-section">
        <h2>Pooled result</h2>
        ${state.prepared ?
          `<p class="subtle">Genuine Primus aggregation completed in ${esc(timeText(state.prepared.wasmMs))}.</p>${action('download-result', 'Export encrypted result', 'primary')}` :
          '<p class="subtle">Accept three reports to generate a pooled result file.</p>'}
        <p class="subtle">The evaluator never receives billing assignments or the owner’s decryption key.</p>
      </aside>
    </div>
  </section>`;
}

let heroCleanup;
function render() {
  const focusId = document.activeElement?.id;
  const tableOpen = document.querySelector('#receipt-table')?.open;
  heroCleanup?.();
  root.innerHTML = { owner: ownerPage, contributor: contributorPage, evaluator: evaluatorPage }[role]();
  if (tableOpen && document.querySelector('#receipt-table')) document.querySelector('#receipt-table').open = true;
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  const hero = document.querySelector('#hero-canvas');
  if (hero) heroCleanup = animateHero(hero);
}
function friendlyError(error) {
  const message = error?.message ?? 'The operation did not complete. Try again.';
  const translations = {
    'native rejected validate_report': 'Primus rejected the ciphertext format. Ask the contributor to export the report again.',
    'native rejected open_aggregate': 'Primus could not open a valid count vector. Ask the evaluator to rerun the current revisions.',
    'foreign or stale close binding': 'This file belongs to a different close, manifest, or public key.',
    'stale result': 'This result does not match the owner’s current revision notices. Ask the evaluator for a refreshed result.',
    'stale revision': 'This revision is already accepted or has been replaced.',
    'nonsequential revision': 'Import the missing prior revision before this replacement.',
  };
  return translations[message] ?? message;
}
async function perform(label, task) {
  if (state.busy) return;
  state.busy = true;
  state.phase = label;
  state.error = '';
  state.message = '';
  render();
  try { await task(); }
  catch (error) { state.error = friendlyError(error); }
  finally { state.busy = false; render(); }
}
async function makeActor(name) {
  const handle = actor(name);
  try { await handle.ready; } catch (error) { handle.terminate(); throw error; }
  return handle;
}
async function ownerStart() {
  const handle = await makeActor('owner');
  try {
    const setup = await handle.call('start', state.manifest);
    state.actor = handle;
    state.setup = setup.packet;
    state.timing = setup.wasmMs;
  } catch (error) { handle.terminate(); throw error; }
}
async function applyNotice(notice) {
  await state.actor.call('acceptNotice', notice);
  state.accept.set(notice.contributor, notice);
}
async function applyResult(packet) {
  const result = await state.actor.call('open', packet);
  if (recent()?.digest === packet.cipherDigest) throw Error('This result is already in the close history.');
  state.results.push({ ...result, digest: packet.cipherDigest, revisions: packet.snapshot.map(([id, rev]) => [id, rev]) });
  state.selected = result.counts.findIndex(count => count !== 1);
  if (state.selected === -1) state.selected = 0;
}
async function demoProvision() {
  let owner;
  const others = [];
  try {
    await ownerStart();
    owner = state.actor;
    phase('Preparing the independent contributor and evaluator workers…');
    for (const name of ['evaluator', ...slots.map(() => 'contributor')]) others.push(await makeActor(name));
    await Promise.all(others.map(handle => handle.call('install', state.setup)));
    state.demo = { evaluator: others[0], apps: others.slice(1), sent: new Map() };
  } catch (error) {
    owner?.terminate();
    others.forEach(a => a.terminate());
    state.actor = null;
    state.setup = null;
    throw error;
  }
}
async function demoPublish(slot, revision, corrected = false) {
  const handle = state.demo.apps[slots.findIndex(row => row.id === slot)];
  const key = slot + ':' + revision;
  let status = state.demo.sent.get(key);
  if (!status) {
    phase('Encrypting ' + actorLabel(slot) + ' revision ' + revision + ' with Primus BFV…');
    const sealed = await handle.call('seal', { contributor: slot, revision, receiptIds: exampleClaims(state.manifest, slot, corrected) });
    status = { sealed, accepted: false, noticed: false };
    state.demo.sent.set(key, status);
  }
  if (!status.accepted) {
    await state.demo.evaluator.call('accept', status.sealed.report);
    status.accepted = true;
  }
  if (!status.noticed) {
    await applyNotice(status.sealed.notice);
    status.noticed = true;
  }
}
async function demoPool() {
  phase('Evaluator is adding the three ciphertexts…');
  const result = await state.demo.evaluator.call('pool');
  phase('Owner is opening the aggregate locally…');
  await applyResult(result.packet);
}
async function guidedStart() {
  state.manifest = makeExample();
  if (!state.demo) await demoProvision();
  for (const { id } of slots) await demoPublish(id, 1);
  await demoPool();
  state.message = 'Primus decrypted 32 pooled counts. The net difference is zero, with one omission and one duplicate.';
  requestAnimationFrame(() => document.querySelector('.totals')?.scrollIntoView({ behavior: 'instant', block: 'center' }));
}
async function correct() {
  await demoPublish('app-b', 2, true);
  await demoPool();
  state.message = 'Beacon revision 2 replaced revision 1. All 32 receipt counts now match.';
}

function reset() {
  if (role === 'owner' && state.setup && !confirm('Start a new close? This discards the current in-memory decryption key.')) return;
  state.actor?.terminate();
  state.demo?.evaluator.terminate();
  state.demo?.apps.forEach(item => item.terminate());
  Object.assign(state, { setup: null, actor: null, demo: null, prepared: null, accept: new Map(),
    results: [], selected: 0, revision: 1, receiptIds: new Set(), error: '', message: '' });
  render();
}
async function importSetup(packet) {
  const handle = await makeActor(role);
  try { await handle.call('install', packet); }
  catch (error) { handle.terminate(); throw error; }
  state.actor = handle;
  state.setup = packet;
  state.message = 'Public setup imported. The manifest is fixed for this close.';
}

const commands = {
  'demo-start': ['Starting the guided Primus close…', guidedStart],
  'demo-start-alt': ['Starting the guided Primus close…', guidedStart],
  'demo-resume': ['Resuming the guided Primus close…', guidedStart],
  'demo-correct': ['Preparing Beacon revision 2…', correct],
  'manual-start': ['Generating the owner key in this browser…', async () => {
    await ownerStart();
    state.message = 'Owner key ready. Export the public setup for the three contributors and evaluator.';
  }],
  'contributor-encrypt': ['Encrypting the private assignment vector…', async () => {
    state.prepared = await state.actor.call('seal', {
      contributor: state.slot, revision: state.revision, receiptIds: [...state.receiptIds],
    });
    state.message = 'Encrypted report ready. Send the report and notice to their separate recipients.';
  }],
  pool: ['Aggregating ciphertext in the evaluator worker…', async () => {
    state.prepared = await state.actor.call('pool');
    state.message = 'Pooled ciphertext ready to send to the owner.';
  }],
};

root.addEventListener('click', event => {
  const receipt = event.target.closest('[data-receipt]');
  if (receipt) { state.selected = Number(receipt.dataset.receipt); render(); return; }
  const button = event.target.closest('[data-action]');
  if (!button || state.busy) return;
  const key = button.dataset.action;
  if (Object.hasOwn(commands, key)) { void perform(...commands[key]); return; }
  if (key === 'reset') { reset(); return; }
  if (key === 'sample-original' || key === 'sample-correction') {
    state.receiptIds = new Set(exampleClaims(state.setup.manifest, state.slot, key === 'sample-correction'));
    state.revision = key === 'sample-correction' ? 2 : 1;
    state.prepared = null;
    state.message = 'Example assignments loaded locally.';
    render();
    return;
  }
  const sealed = state.prepared;
  if (key === 'download-setup') download(state.setup, 'gasdocket-public-setup.json');
  if (key === 'download-report') download(sealed.report, `gasdocket-${sealed.report.contributor}-r${sealed.report.revision}-encrypted.json`);
  if (key === 'download-notice') download(sealed.notice, `gasdocket-${sealed.notice.contributor}-r${sealed.notice.revision}-notice.json`);
  if (key === 'download-result') download(sealed.packet, 'gasdocket-pooled-result.json');
  if (key === 'download-summary') download(makeSummary(state.setup, recent(), state.results[0]), 'gasdocket-close-summary.json');
});

root.addEventListener('input', event => {
  const input = event.target;
  if (input.dataset.claim === undefined && input.id !== 'report-revision' && input.id !== 'contributor-slot') return;
  if (input.dataset.claim !== undefined) {
    const id = state.setup.manifest.receipts[Number(input.dataset.claim)].id;
    if (input.checked) state.receiptIds.add(id); else state.receiptIds.delete(id);
    document.querySelector('#selection-count').textContent = state.receiptIds.size + ' selected';
  } else if (input.id === 'report-revision') {
    state.revision = input.value === '' ? '' : Number(input.value);
  } else {
    state.slot = input.value;
    state.revision = 1;
    state.receiptIds = new Set();
    state.prepared = null;
    render();
    return;
  }
  if (state.prepared) { state.prepared = null; render(); }
});

root.addEventListener('change', event => {
  const kind = event.target.dataset.file;
  const selectedFile = event.target.files?.[0];
  if (!kind || !selectedFile) return;
  void perform('Validating ' + kind + ' file…', async () => {
    const packet = await readFilePacket(selectedFile);
    if (kind === 'manifest') {
      state.manifest = validateManifest(packet);
      state.message = 'Synthetic receipt manifest loaded. Create a close to freeze this version.';
    } else if (kind === 'setup') await importSetup(packet);
    else if (kind === 'notice') {
      await applyNotice(packet);
      state.message = actorLabel(packet.contributor) + ' revision ' + packet.revision + ' notice accepted.';
    } else if (kind === 'report') {
      await state.actor.call('accept', packet);
      state.accept.set(packet.contributor, packet);
      state.prepared = null;
      state.message = actorLabel(packet.contributor) + ' revision ' + packet.revision + ' ciphertext accepted.';
    } else if (kind === 'result') {
      await applyResult(packet);
      state.message = 'Primus opened the pooled result in this owner browser.';
    }
  });
});

render();
wireIntro(role === 'owner');
