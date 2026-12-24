import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
import { resolve, join } from 'node:path';

const require = createRequire(import.meta.url);
const playwrightPath = process.env.GASDOCKET_PLAYWRIGHT ||
  '/Users/alamin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright';
const { chromium } = require(playwrightPath);
const chrome = process.env.GASDOCKET_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = Number(process.env.GASDOCKET_PORT || 4197);
const origin = process.env.GASDOCKET_URL || 'http://127.0.0.1:' + port;
const polishOnly = process.env.GASDOCKET_POLISH === '1';
const output = resolve(process.env.GASDOCKET_AUDIT_OUT || 'tmp/browser-audit');
const server = process.env.GASDOCKET_URL ? null : spawn(process.execPath, ['scripts/serve.mjs'], {
  env: { ...process.env, GASDOCKET_PORT: String(port) }, stdio: 'inherit',
});
const evidence = { origin, timestamp: new Date().toISOString(), checks: [], wasm: {}, errors: [] };
const browsers = new Set();
const start = performance.now();
const large = { width: 1440, height: 1050 };
const small = { width: 390, height: 844 };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
await mkdir(output, { recursive: true });

async function ready() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(origin);
      if (response.ok) return response;
    } catch {}
    await pause(200);
  }
  throw Error('Could not reach ' + origin);
}

async function page(role, viewport, extra = {}) {
  const browser = await chromium.launch({
    executablePath: chrome, headless: true, timeout: 15000,
    args: ['--disable-background-networking', '--disable-component-update'],
  });
  browsers.add(browser);
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  const pid = processInfo.find(process => process.type === 'browser').id;
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...extra });
  const tab = await context.newPage();
  tab.setDefaultTimeout(12000);
  tab.on('pageerror', error => evidence.errors.push(error.message));
  await tab.goto(origin + '/' + role, { waitUntil: 'networkidle' });
  assert.equal(await tab.title(), 'GasDocket | Confidential Gas Reconciliation');
  return { tab, pid, browser };
}

async function close(...roles) {
  await Promise.all(roles.map(async ({ browser }) => {
    await browser.close();
    browsers.delete(browser);
  }));
}
async function shoot(tab, name, fullPage = false) {
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(output, name + '.png'), fullPage, animations: 'disabled' });
}
async function overflow(tab) {
  assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
async function visible(tab, selector) {
  await tab.locator(selector).waitFor({ state: 'visible' });
}
async function click(tab, action) {
  await tab.locator('#action-' + action).click();
}
async function packet(tab, action) {
  const [download] = await Promise.all([tab.waitForEvent('download'), click(tab, action)]);
  const path = await download.path();
  const bytes = await readFile(path);
  return { name: download.suggestedFilename(), mimeType: 'application/json', buffer: bytes };
}
async function upload(tab, field, payload) {
  await tab.locator('#input-' + field).setInputFiles(payload);
}
const fixture = JSON.parse(await readFile(new URL('../checkpoint/feasibility/transport/public-close.json', import.meta.url))).manifest;
const expected = {
  original: { exceptions: '2 unresolved exceptions', net: '0 wei', omissions: '20,000,000,000,000 wei', overbookings: '20,000,000,000,000 wei' },
  corrected: { matches: '32/32 receipts matched', net: '0 wei' },
};

async function milestones(tab, completed) {
  assert.equal(await tab.locator('.milestones [data-complete="true"]').count(), completed);
  if (completed < 7) assert.equal(await tab.locator('.milestones [aria-current="step"]').getAttribute('data-milestone'), String(completed + 1));
}

async function polishNavigation(tab) {
  const footer = tab.locator('footer');
  assert.deepEqual(await footer.getByRole('link').allTextContents(), ['Privacy & Security', 'GitHub']);
  assert.equal(await footer.getByRole('link', { name: 'GitHub' }).getAttribute('href'), 'https://github.com/alaminvyn/gasdocket');
  await tab.getByRole('link', { name: 'Receipt provenance' }).click();
  await tab.getByRole('heading', { name: 'Receipt provenance' }).waitFor();
  assert.equal(await tab.locator('a[href^="https://basescan.org/tx/"]').count(), 3);
  await overflow(tab);
  await tab.goBack();
  await footer.getByRole('link', { name: 'Privacy & Security' }).click();
  await tab.getByRole('heading', { name: 'Privacy & Security' }).waitFor();
  await overflow(tab);
  await tab.goBack();
  for (const [role, title] of [['Contributor', 'Contributor reports'], ['Evaluator', 'Encrypted report pooling']]) {
    await tab.locator('#roles').getByRole('link', { name: role }).click();
    await tab.getByRole('heading', { name: title }).waitFor();
    await visible(tab, '#input-setup');
    await overflow(tab);
    await tab.goBack();
  }
}

async function guided(view, prefix, screenshots) {
  const { tab } = view;
  if (screenshots && prefix === 'desktop') {
    await visible(tab, '#intro[open]');
    await tab.waitForFunction(() => Number(document.querySelector('#intro-progress').value) >= .48);
    await shoot(tab, 'introduction');
    await tab.locator('#launch').click();
    await tab.locator('#intro').waitFor({ state: 'hidden' });
    await shoot(tab, 'landing');
    await tab.locator('#replay').click();
    await visible(tab, '#intro[open]');
    await tab.locator('#skip-intro').click();
  } else {
    await visible(tab, '#intro[open]');
    await tab.locator('#launch').click();
  }
  if (polishOnly) await polishNavigation(tab);
  await click(tab, 'demo-start');
  await visible(tab, '.totals');
  assert.match(await tab.locator('.totals').innerText(), /2 unresolved exceptions/);
  await milestones(tab, 4);
  assert.equal(await tab.locator('.receipt.missing').count(), 1);
  assert.equal(await tab.locator('.receipt.duplicate').count(), 1);
  assert.match(await tab.locator('.total-value.net').innerText(), /\b0 wei/);
  assert.match(await tab.locator('.total-value.missing').innerText(), /20,000,000,000,000 wei/);
  assert.match(await tab.locator('.total-value.duplicate').innerText(), /20,000,000,000,000 wei/);
  await tab.locator('#filter-missing').click();
  assert.equal(await tab.locator('.receipt').count(), 1);
  await visible(tab, '.receipt.missing');
  await tab.locator('#filter-duplicate').click();
  assert.equal(await tab.locator('.receipt').count(), 1);
  await visible(tab, '.receipt.duplicate');
  await tab.locator('#filter-all').click();
  await tab.getByRole('button', {name: 'op-31, Unresolved · duplicate'}).click();
  assert.match(await tab.locator('.inspector').innerText(), /op-31[\s\S]*Unresolved · duplicate[\s\S]*Claim count\s+2/);
  await click(tab, 'review-result');
  await milestones(tab, 5);
  await overflow(tab);
  if (screenshots) {
    await tab.evaluate(() => window.scrollTo(0, 0));
    await shoot(tab, prefix === 'desktop' ? 'desktop' : 'mobile', prefix === 'mobile');
  }
  await tab.locator('#receipt-table summary').click();
  assert.equal(await tab.locator('#receipt-table tbody tr').count(), fixture.receipts.length);
  await click(tab, 'demo-correct');
  await tab.getByText('All receipts match', { exact: true }).waitFor();
  await milestones(tab, 4);
  assert.equal(await tab.locator('.receipt.matched, .receipt.resolved').count(), 32);
  await tab.locator('#filter-resolved').click();
  assert.equal(await tab.locator('.receipt.resolved').count(), 2);
  assert.match(await tab.locator('.receipt-map').innerText(), /0 → 1[\s\S]*2 → 1/);
  assert.equal(await tab.locator('#receipt-table').getAttribute('open'), '');
  await click(tab, 'review-result');
  await milestones(tab, 6);
  assert.equal(await tab.locator('#action-download-summary').count(), 0);
  await click(tab, 'prepare-signoff');
  await milestones(tab, 7);
  if (polishOnly) {
    await tab.getByRole('heading', { name: 'Close status' }).waitFor();
    assert.equal(await tab.locator('#action-download-summary').innerText(), 'Export reconciliation report');
    assert.equal(await tab.getByText('Contributor notice', { exact: true }).count(), 0);
  }
  const summary = JSON.parse((await packet(tab, 'download-summary')).buffer.toString());
  assert.equal(summary.status, 'ready-for-human-sign-off');
  assert.equal(summary.baseline.exactWei.omittedWei, '20000000000000');
  assert.equal(summary.baseline.exactWei.excessWei, '20000000000000');
  assert.equal(summary.result.counts.matched, 32);
  assert.equal(summary.result.exactWei.chainWei, '9472744527240497');
  assert.ok(!JSON.stringify(summary).includes('op-31'));
  await overflow(tab);
  if (screenshots && prefix === 'desktop') {
    await tab.locator('#receipt-table summary').click();
    await tab.evaluate(() => window.scrollTo(0, 0));
    await shoot(tab, 'corrected');
  }
  evidence.checks.push({ workflow: 'guided-' + prefix, before: expected.original,
    after: expected.corrected, summaryMatches: true, overflow: false, receiptTable: true,
    filters: true, originalVsCorrected: ['0 → 1', '2 → 1'], signOffPreparation: true,
    ...(polishOnly && { productNavigation: true }) });
}

async function baseExample() {
  const view = await page('', large, { reducedMotion: 'reduce' });
  const { tab } = view;
  await tab.locator('#skip-intro').click();
  await click(tab, 'demo-base');
  await visible(tab, '.totals');
  assert.match(await tab.locator('.scope-line').innerText(), /Historical Base receipts · synthetic assignments/);
  assert.match(await tab.locator('.total-value.net').innerText(), /-591,071,252,808 wei/);
  assert.match(await tab.locator('.total-value.missing').innerText(), /2,542,125,436,440 wei/);
  assert.match(await tab.locator('.total-value.duplicate').innerText(), /1,951,054,183,632 wei/);
  assert.match(await tab.locator('.inspector a').getAttribute('href'), /basescan.org\/tx\/0xeeb16e1/);
  const original = JSON.parse((await packet(tab, 'download-summary')).buffer.toString());
  assert.equal(original.result.exactWei.chainWei, '5631246888776');
  await tab.evaluate(() => window.scrollTo(0, 0));
  await shoot(tab, 'base-receipts');
  await click(tab, 'demo-correct');
  await tab.getByText('All receipts match', { exact: true }).waitFor();
  assert.equal(await tab.locator('.receipt.matched, .receipt.resolved').count(), 3);
  assert.match(await tab.locator('.total-value.net').innerText(), /\b0 wei/);
  evidence.checks.push({ workflow: 'base-history', exactWei: original.result.exactWei, corrected: 3 });
  await close(view);
}

async function separateBrowser(viewport, capture = false) {
  const owner = await page('', viewport, { reducedMotion: 'reduce' });
  const { tab } = owner;
  await visible(tab, '#intro[open]');
  assert.ok(await tab.locator('#launch').isEnabled());
  await tab.locator('#skip-intro').click();
  await click(tab, 'manual-start');
  await milestones(tab, 1);
  await click(tab, 'manual-lock');
  await visible(tab, '#action-download-setup');
  await milestones(tab, 2);
  const setup = await packet(tab, 'download-setup');
  const authors = [];
  for (const id of ['app-a', 'app-b', 'app-c']) {
    authors.push(await page('?role=contributor&slot=' + id, viewport));
  }
  const evaluator = await page('?role=evaluator', viewport);
  const pids = [owner, ...authors, evaluator].map(view => view.pid);
  assert.equal(new Set(pids).size, 5);
  assert.equal(await owner.tab.locator('[data-file="report"]').count(), 0);
  const encrypted = [];
  await upload(evaluator.tab, 'setup', setup);
  await visible(evaluator.tab, '#input-report');
  assert.equal(await evaluator.tab.locator('#action-pool').isDisabled(), true);
  for (const author of authors) {
    await upload(author.tab, 'setup', setup);
    await visible(author.tab, '#action-sample-original');
    await click(author.tab, 'sample-original');
    await click(author.tab, 'contributor-encrypt');
    await visible(author.tab, '#action-download-report');
    const report = await packet(author.tab, 'download-report');
    const notice = await packet(author.tab, 'download-notice');
    const body = JSON.parse(report.buffer.toString());
    const signal = JSON.parse(notice.buffer.toString());
    assert.ok(body.ciphertext && !('receiptIds' in body));
    assert.equal('ciphertext' in signal, false);
    assert.equal(body.cipherDigest, signal.cipherDigest);
    encrypted.push(report);
    await upload(evaluator.tab, 'report', report);
    await evaluator.tab.getByText(/ciphertext accepted/).waitFor();
    await upload(tab, 'notice', notice);
    await tab.getByText(/notice accepted/).waitFor();
    await overflow(author.tab);
  }
  if (capture) await shoot(authors[1].tab, 'contributor');
  await click(evaluator.tab, 'pool');
  await visible(evaluator.tab, '#action-download-result');
  assert.equal(await evaluator.tab.locator('.receipt-map').count(), 0);
  assert.equal(await evaluator.tab.locator('.totals').count(), 0);
  const result = await packet(evaluator.tab, 'download-result');
  if (capture) await shoot(evaluator.tab, 'evaluator');
  await upload(tab, 'result', result);
  await visible(tab, '#action-owner-open');
  await milestones(tab, 4);
  assert.equal(await tab.locator('.totals').count(), 0);
  await click(tab, 'owner-open');
  await tab.getByText('2 unresolved exceptions', { exact: true }).waitFor();
  await click(tab, 'review-result');
  await milestones(tab, 5);
  assert.equal(await tab.locator('.receipt.missing').count(), 1);
  assert.equal(await tab.locator('.receipt.duplicate').count(), 1);
  await upload(evaluator.tab, 'report', encrypted[1]);
  await evaluator.tab.getByRole('alert').getByText(/already accepted/).waitFor();
  const beacon = authors[1].tab;
  await click(beacon, 'sample-correction');
  await click(beacon, 'contributor-encrypt');
  await visible(beacon, '#action-download-report');
  const correctedReport = await packet(beacon, 'download-report');
  const correctedNotice = await packet(beacon, 'download-notice');
  await upload(evaluator.tab, 'report', correctedReport);
  await evaluator.tab.getByText(/revision 2 ciphertext accepted/).waitFor();
  assert.equal(await evaluator.tab.locator('#action-download-result').count(), 0);
  await upload(tab, 'notice', correctedNotice);
  await tab.getByText(/revision 2 notice accepted/).waitFor();
  await milestones(tab, 2);
  await visible(tab, '.stale-result');
  assert.equal(await tab.locator('.totals, #action-download-summary, #action-review-result, #action-prepare-signoff').count(), 0);
  await upload(tab, 'result', result);
  await tab.getByRole('alert').getByText(/current revision notices/).waitFor();
  await click(evaluator.tab, 'pool');
  await visible(evaluator.tab, '#action-download-result');
  await upload(tab, 'result', await packet(evaluator.tab, 'download-result'));
  await visible(tab, '#action-owner-open');
  await click(tab, 'owner-open');
  await tab.getByText('All receipts match', { exact: true }).waitFor();
  assert.equal(await tab.locator('.receipt.matched, .receipt.resolved').count(), 32);
  await click(tab, 'review-result');
  await click(tab, 'prepare-signoff');
  await milestones(tab, 7);
  await click(beacon, 'sample-original');
  await beacon.locator('#report-revision').fill('3');
  await click(beacon, 'contributor-encrypt');
  await visible(beacon, '#action-download-notice');
  await upload(evaluator.tab, 'report', await packet(beacon, 'download-report'));
  await evaluator.tab.getByText(/revision 3 ciphertext accepted/).waitFor();
  await upload(tab, 'notice', await packet(beacon, 'download-notice'));
  await tab.getByText(/revision 3 notice accepted/).waitFor();
  await milestones(tab, 2);
  assert.equal(await tab.locator('.totals, #action-download-summary').count(), 0);
  await Promise.all([tab, evaluator.tab].map(overflow));
  evidence.checks.push({ workflow: 'manual-' + viewport.width, browserPids: pids, exactEqualNetClose: true,
    corrected: 32, staleReportRejected: true, staleResultRejected: true, privacyBoundary: true, overflow: false,
    noticeInvalidatesPriorReview: true, importBeforeDecrypt: true, signOffPreparation: true, signOffInvalidation: true });
  await close(owner, ...authors, evaluator);
}

try {
  const response = await ready();
  if (origin.startsWith('https:')) assert.match(response.headers.get('content-security-policy'), /wasm-unsafe-eval/);
  for (const role of ['owner', 'contributor', 'evaluator']) {
    const served = await fetch(origin + '/wasm/' + role + '.wasm');
    assert.match(served.headers.get('content-type'), /application\/wasm/);
    const digest = sha(Buffer.from(await served.arrayBuffer()));
    assert.equal(digest, sha(await readFile(new URL('../public/wasm/' + role + '.wasm', import.meta.url))));
    evidence.wasm[role] = digest;
  }
  const desktop = await page('', large);
  evidence.chrome = desktop.browser.version();
  await guided(desktop, 'desktop', true);
  await close(desktop);
  const mobile = await page('', small, { reducedMotion: 'reduce', isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await guided(mobile, 'mobile', true);
  await close(mobile);
  await baseExample();
  await separateBrowser(large, true);
  if (!polishOnly) await separateBrowser(small);
  assert.deepEqual(evidence.errors, []);
  evidence.status = 'PASS';
} catch (error) {
  evidence.status = 'FAIL';
  evidence.error = error.stack;
  console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([...browsers].map(browser => browser.close()));
  server?.kill();
  evidence.wallMs = Math.round(performance.now() - start);
  await writeFile(join(output, 'audit.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence, null, 2));
}
