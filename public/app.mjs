import { actor } from './session.mjs';
import { slots, makeExample, exampleClaims, isExampleManifest, validateManifest, readFilePacket, makeSummary, formatWei, formatEth } from './model.mjs';
import { animateHero, wireIntro } from './intro.mjs';
import { makeBaseExample } from './receipt-fixture.mjs';
import { activePool, currentResult, closeMilestones, receiptState, matchesReceiptFilter } from './close.mjs';

const url = new URL(location.href);
const role = ['contributor', 'evaluator'].includes(url.searchParams.get('role')) ? url.searchParams.get('role') : 'owner';
const root = document.querySelector('#workspace');
const esc = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const state = {
  manifest: makeExample(), setup: null, selected: 0, busy: false, phase: '', error: '', message: '',
  draft: false, accept: new Map(), results: [], demo: null, filter: 'all', pool: null, reviewed: false, signoff: false,
  slot: slots.some(item => item.id === url.searchParams.get('slot')) ? url.searchParams.get('slot') : 'app-a',
  revision: 1, receiptIds: new Set(), prepared: null, actor: null,
};
const recent = () => state.results.at(-1);
const gist = id => esc(id.slice(0, 14) + '…' + id.slice(-6));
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
  return `<div class="scope-line"><span>${m.receipts.length} receipts</span><span>${m.source === 'base-history' ? 'Historical Base receipts · synthetic assignments' : 'Synthetic receipt fixture'}</span>${
    state.setup ? `<span class="mono">Close ${esc(state.setup.closeId.slice(0, 8))}</span>` : ''
  }</div>`;
}
function homeHero() {
  return `<section class="hero"><div class="container hero-grid">
    <div class="hero-copy">
      <div class="eyebrow"><span class="signal"></span> ERC-4337 gas reconciliation</div>
      <h1>Close the books.<br><em>Keep the records private.</em></h1>
      <p>Find missing and duplicate sponsorship charges across three billing reports, even when the invoice total balances.</p>
      <div class="actions">${action('demo-start', 'Run guided close <span aria-hidden="true">→</span>', 'primary')}
        <a class="button ghost" href="#start-options">Create a close</a></div>
    </div>
    <div class="hero-visual"><canvas id="hero-canvas" width="670" height="440" aria-hidden="true"></canvas></div>
  </div></section>`;
}
function milestoneRail() {
  const steps = closeMilestones(state);
  const next = steps.findIndex(step => !step.done);
  return `<ol class="milestones" aria-label="Close milestones">${steps.map(({name, done}, i) =>
    `<li data-milestone="${i + 1}" data-complete="${done}" ${i === next ? 'aria-current="step"' : ''}>
      <span class="step-number" aria-hidden="true">${done ? '✓' : i + 1}</span>
      <span>${name}<span class="sr-only">${done ? ', complete' : ', pending'}</span></span>
    </li>`).join('')}</ol>`;
}
function ownerControls(current) {
  const parts = [];
  if (!state.setup) {
    return action('manual-lock', 'Lock manifest & create key', 'primary') + action('reset', 'Back', 'ghost compact');
  }
  if (!state.demo) parts.push(action('download-setup', 'Export public setup', 'ghost'));
  if (activePool(state) && !current) parts.push(action('owner-open', 'Decrypt pooled result', 'primary'));
  else if (current && !state.reviewed) parts.push(action('review-result', 'Mark result reviewed', 'primary'));
  else if (current && !current.exceptions.length && !state.signoff) parts.push(action('prepare-signoff', 'Prepare sign-off', 'primary'));
  if (current?.exceptions.length && state.demo) {
    parts.push(action('demo-correct', 'Apply Beacon correction', state.reviewed ? 'primary' : 'ghost'));
  }
  if (state.demo && !current && !recent() && !activePool(state)) parts.push(action('demo-resume', 'Resume guided close', 'primary'));
  if (state.demo && !current && recent() && !activePool(state)) parts.push(action('demo-correct', 'Retry Beacon correction', 'primary'));
  parts.push(action('reset', 'New close', 'ghost compact'));
  return parts.join('');
}
function closeReadiness(current) {
  if (!state.setup) return '<p>Inspect the receipts, then lock the manifest to create the owner key.</p>';
  if (!current) {
    if (activePool(state)) return '<p>The pool matches the accepted revisions and can be opened in this tab.</p>';
    if (recent()) return '<p>A revision changed. The prior close stays in history while the evaluator prepares a new pool.</p>';
    if (!state.demo) return `<p>${readyCount()} of 3 notices accepted. Collect a pool from the evaluator after all reports arrive.</p>`;
    return '<p>Waiting for the encrypted pool.</p>';
  }
  if (!state.reviewed) return '<p>Check the counts and exact wei totals, then mark the result reviewed.</p>';
  if (current.exceptions.length) return `<p>${current.exceptions.length} unresolved ${current.exceptions.length === 1 ? 'receipt' : 'receipts'}. Replace the affected reports and re-aggregate.</p>`;
  if (state.signoff) return '<p>Export the minimized report for your reviewer.</p>';
  return '<p>Prepare the report for human sign-off.</p>';
}
function ownerPage() {
  const current = currentResult(state);
  if (!state.draft && !state.setup) return homeHero() + `<section class="container section start-area" id="start-options">
    ${announce()}
    <div class="surface start-panel">
      <div><h2>Start a separate-browser close</h2><p class="subtle">Inspect and lock a receipt set before collecting reports. <a href="./review.html#base-receipts">Base fixture evidence</a></p>
        ${activeMeta()}</div>
      <div class="actions">${action('manual-start', 'Create close session', 'dark')}
        ${action('demo-base', 'Run Base receipt example')}
        ${file('manifest', 'Load synthetic manifest')}</div>
    </div>
  </section>`;
  const previous = recent();
  const display = current || previous;
  const stale = Boolean(previous && !current);
  return `<section class="work-head"><div class="container work-inner">
    <div><p class="eyebrow">${state.demo ? 'Guided close' : 'Close Studio'}</p>
      <h1>${esc(state.manifest.name)}</h1>${activeMeta()}</div>
    <div class="head-actions">${ownerControls(current)}</div>
  </div></section>
  <section class="container section active-studio">
    ${announce()}
    <div class="close-track">${milestoneRail()}</div>
    ${current ? totals(current) : stale ? `<div class="stale-result" role="status"><strong>Prior result</strong><span>${state.pool ? 'The new pool is ready to decrypt.' : 'A new aggregation is required.'}</span></div>` : ''}
    <div class="workspace-grid">
      <section class="explorer">
        <div class="section-head">
          <h2>Receipts</h2><span class="mono small">${state.setup ? 'Locked' : 'Draft'} · ${state.manifest.receipts.length}</span>
        </div>
        ${receiptMap(state.manifest, display)}
      </section>
      <aside class="side">
        <section class="surface side-section readiness">
          <h2>Close readiness</h2>
          ${closeReadiness(current)}
          ${current && (state.signoff || current.exceptions.length) ? action('download-summary', state.signoff ? 'Export sign-off report' : 'Export exceptions', state.signoff ? 'dark' : 'secondary') : ''}
        </section>
        ${state.setup ? `<section class="surface side-section">
          <h2>Contributor revisions</h2>${revisionRows()}
          ${state.demo ? '' : `<div class="actions file-stack">${file('notice', 'Import notice')}${file('result', 'Import encrypted pool', 'dark', readyCount() < 3)}</div>`}
        </section>` : ''}
        ${previous ? `<section class="surface side-section"><h2>Close history</h2>${history()}</section>` : ''}
      </aside>
    </div>
  </section>`;
}
function totals(result) {
  const cards = [
    ['Gross omissions', result.gas.omittedWei, 'missing'],
    ['Gross overbookings', result.gas.excessWei, 'duplicate'],
    ['Net difference', result.gas.netWei, 'net'],
  ];
  const matching = result.counts.length - result.exceptions.length;
  return `<section class="totals" aria-label="Reconciliation totals">
    <div class="totals-heading">
      <h2>${result.exceptions.length ? result.exceptions.length + ' unresolved exceptions' : state.signoff ? 'Ready for human sign-off' : 'All receipts match'}</h2>
      <span class="mono small">${matching}/${result.counts.length} matched</span>
    </div>
    <div class="total-strip">${cards.map(([label, value, kind]) => `<div class="total-value ${kind}"><span>${label}</span><strong>${esc(formatEth(value))}</strong><small>${esc(formatWei(value))} wei</small></div>`).join('')}</div>
  </section>`;
}
function receiptMap(manifest, result) {
  const original = state.results[0];
  const classify = index => receiptState(result?.counts[index], original?.counts[index]);
  const rows = manifest.receipts.map((row, index) => ({ row, index })).filter(({index}) =>
    matchesReceiptFilter(state.filter, result?.counts[index], original?.counts[index]));
  const entry = rows.find(({index}) => state.selected === index) || rows[0];
  const filters = [['all','All'],['missing','Missing'],['duplicate','Duplicate'],['resolved','Resolved']];
  const labels = {
    missing: 'Unresolved · missing', duplicate: 'Unresolved · duplicate',
    resolved: 'Resolved', matched: 'Matched', pending: 'Awaiting pool',
  };
  const compare = Boolean(result && original && result !== original);
  const value = index => {
    const count = result?.counts[index];
    return count === undefined ? 'Pending' : compare ?
      original.counts[index] + ' → ' + count : String(count);
  };
  const selected = entry?.row;
  const historyNote = compare ? 'Claim counts shown original → displayed close.' : '';
  return `${result ? `<div class="receipt-filters" role="group" aria-label="Filter receipts">
    ${filters.map(([key,label]) => `<button type="button" id="filter-${key}" data-filter="${key}" aria-pressed="${state.filter === key}">${label}<span>
      ${key === 'all' ? manifest.receipts.length : manifest.receipts.filter((_, index) => classify(index) === key).length}</span></button>`).join('')}</div>` : ''}
    ${rows.length ? `
      <div class="receipt-map" aria-label="Receipt map">${rows.map(({row, index}) =>
        `<button type="button" id="receipt-${index}" data-receipt="${index}" aria-pressed="${entry.index === index}" class="receipt ${classify(index)}"
        aria-label="${esc(row.id)}, ${labels[classify(index)]}">
        <span>${String(index).padStart(2, '0')}</span><strong>${value(index) === 'Pending' ? '·' : value(index)}</strong></button>`).join('')}</div>
      <div class="inspector">
        <div><h3>${esc(selected.id)}</h3><p class="subtle">${labels[classify(entry.index)]}</p></div>
        <dl><div><dt>Exact gas cost</dt><dd class="mono">${esc(formatWei(selected.wei))} wei</dd></div>
        <div><dt>${compare ? 'Original → displayed' : 'Claim count'}</dt><dd>${value(entry.index)}</dd></div>
        <div><dt>Execution</dt><dd>${selected.success ? 'Succeeded' : 'Reverted · gas recorded'}</dd></div>
        <div><dt>Receipt locator</dt><dd class="mono" title="${esc(selected.transaction)}">${manifest.source === 'base-history' ?
          `<a href="https://basescan.org/tx/${esc(selected.transaction)}" target="_blank" rel="noopener">Block ${selected.blockNumber} · log ${selected.logIndex}</a>` :
          `${gist(selected.transaction)} / ${selected.logIndex}`}</dd></div></dl>
      </div>
    ` : '<p class="empty-filter">No receipts in this view.</p>'}
    <details id="receipt-table"><summary>View ${state.filter === 'all' ? 'all' : state.filter} receipts as a table</summary>
    ${historyNote ? `<p class="subtle">${historyNote}</p>` : ''}
    <div class="table-scroll"><table><thead><tr><th scope="col">Receipt</th><th scope="col">Gas cost (wei)</th><th scope="col">Execution</th><th scope="col">Claims</th><th scope="col">State</th></tr></thead>
    <tbody>${rows.map(({row,index}) => `<tr><th scope="row">${esc(row.id)}</th><td class="mono">${esc(formatWei(row.wei))}</td><td>${row.success ? 'Success' : 'Reverted'}</td><td>${value(index)}</td><td>${labels[classify(index)]}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function history() {
  return `<ol class="timeline">${state.results.map((result, index) => `<li><strong>${index === 0 ? 'Original result' : 'Result ' + (index + 1)}</strong>
    <span>${result.exceptions.length} ${result.exceptions.length === 1 ? 'exception' : 'exceptions'} · net ${esc(formatWei(result.gas.netWei))} wei</span>
    <span class="mono">${result.snapshot.map(([id, revision]) => actorLabel(id) + ' r' + revision).join(' / ')}</span></li>`).join('')}</ol>`;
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
    'Select the receipts your ledger booked, then encrypt the report.');
  if (!state.setup) return header + `<section class="container section entrance">${announce()}
    <h2>Import the public setup</h2><p>Use the public setup file from the close owner.</p>
    ${file('setup', 'Import public setup', 'dark')}
    <p class="subtle">Use synthetic billing assignments.</p></section>`;
  return header + `<section class="container section">
    ${announce()}
    <div class="workspace-grid contributor-grid">
      <section class="surface assignment">
        <div class="section-head"><div><h2>Billing assignments</h2></div>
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
          ${isExampleManifest(state.setup.manifest) ?
            `<div class="actions file-stack">${action('sample-original', 'Load example assignments')}${state.slot === 'app-b' ? action('sample-correction', 'Load Beacon correction') : ''}</div>` : ''}
          ${action('contributor-encrypt', 'Encrypt report', 'dark')}
          <p class="subtle">Keep one file per revision. Increment the revision when replacing an accepted report.</p>
        </section>
        <section class="surface side-section">
          <h2>Handoff</h2>
          ${state.prepared ?
            `<p class="subtle">Primus encrypted ${esc(actorLabel(state.prepared.report.contributor))} revision ${state.prepared.report.revision} in ${esc(timeText(state.prepared.wasmMs))}.</p>
              <div class="actions file-stack">${action('download-report', 'Report · for evaluator', 'dark')}${action('download-notice', 'Notice · for owner')}</div>` :
            '<p class="subtle">Encrypt a report to generate a ciphertext file and a separate revision notice.</p>'}
          <p class="subtle">Send the owner only the notice. The owner can decrypt any individual report they obtain.</p>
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
    ${announce()}
    <div class="workspace-grid evaluator-grid">
      <section class="surface side-section">
        <div class="section-head"><div><h2>Contributor reports</h2></div>
          <span class="mono small">${readyCount()}/3 ready</span></div>
        ${revisionRows()}
        <div class="actions">${file('report', 'Import encrypted report')}${action('pool', 'Aggregate ciphertext', 'dark', readyCount() !== 3)}</div>
        <p class="subtle">A replacement report clears the previous pool.</p>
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
  } catch (error) { handle.terminate(); throw error; }
}
async function applyNotice(notice) {
  await state.actor.call('acceptNotice', notice);
  state.accept.set(notice.contributor, notice);
  state.pool = null;
  state.reviewed = false;
  state.signoff = false;
}
async function stagePool(packet) {
  await state.actor.call('inspect', packet);
  if (state.pool?.cipherDigest === packet.cipherDigest) throw Error('This pool is already in the close.');
  state.pool = packet;
  state.reviewed = false;
  state.signoff = false;
}
async function openPool() {
  const packet = activePool(state);
  if (!packet) throw Error('Import a pool for the current revisions first.');
  if (currentResult(state)) throw Error('This pool is already open.');
  const result = await state.actor.call('open', packet);
  state.results.push({ ...result, digest: packet.cipherDigest, snapshot: packet.snapshot });
  state.filter = 'all';
  state.selected = Math.max(0, result.counts.findIndex(count => count !== 1));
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
  await stagePool(result.packet);
  await openPool();
}
async function guidedStart(example = makeExample) {
  state.draft = true;
  if (!state.demo) {
    state.manifest = example();
    await demoProvision();
  }
  for (const { id } of slots) await demoPublish(id, 1);
  await demoPool();
  state.message = 'Primus BFV opened the example pool.';
}
async function correct() {
  await demoPublish('app-b', 2, true);
  await demoPool();
  state.message = 'Beacon revision 2 was included in the new pool.';
}

function reset() {
  if (role === 'owner' && state.setup && !confirm('Start a new close? This discards the current in-memory decryption key.')) return;
  state.actor?.terminate();
  state.demo?.evaluator.terminate();
  state.demo?.apps.forEach(item => item.terminate());
  Object.assign(state, { setup: null, actor: null, demo: null, prepared: null, accept: new Map(), draft: false,
    pool: null, reviewed: false, signoff: false, filter: 'all', results: [], selected: 0, revision: 1, receiptIds: new Set(), error: '', message: '' });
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
  'demo-resume': ['Resuming the guided Primus close…', () => guidedStart(() => state.manifest)],
  'demo-base': ['Starting the Base receipt close…', () => guidedStart(makeBaseExample)],
  'demo-correct': ['Preparing Beacon revision 2…', correct],
  'manual-lock': ['Generating the owner key…', async () => {
    await ownerStart();
    state.message = 'Manifest locked. Export the public setup for the contributors and evaluator.';
  }],
  'owner-open': ['Decrypting pooled counts locally…', openPool],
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
  if (state.busy) return;
  const filter = event.target.closest('[data-filter]');
  if (filter) {
    state.filter = filter.dataset.filter;
    const displayed = currentResult(state) || recent();
    const original = state.results[0];
    state.selected = Math.max(0, state.manifest.receipts.findIndex((_, index) =>
      matchesReceiptFilter(state.filter, displayed?.counts[index], original?.counts[index])));
    render();
    return;
  }
  if (!button) return;
  const key = button.dataset.action;
  if (key === 'manual-start') { state.draft = true; state.message = ''; state.error = ''; render(); return; }
  if (key === 'review-result' && currentResult(state)) { state.reviewed = true; state.message = ''; render(); return; }
  if (key === 'prepare-signoff' && closeMilestones(state)[5].done) { state.signoff = true; state.message = ''; render(); return; }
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
  if (key === 'download-summary') {
    const current = currentResult(state);
    if (current && (state.signoff || current.exceptions.length)) {
      download(makeSummary(state.setup, current, state.results[0], state.signoff), 'gasdocket-close-summary.json');
    }
  }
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
      await stagePool(packet);
      state.message = '';
    }
  });
});

render();
wireIntro(role === 'owner');
