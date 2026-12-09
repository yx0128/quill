#!/usr/bin/env node
/**
 * Headless browser smoke test for Quill.
 *
 * Prerequisites:
 *   npm run build
 *   NODE_ENV=production npm start   (http://127.0.0.1:4318)
 *
 * Then:
 *   npm run smoke
 *
 * Against the static GitHub Pages demo (after `npm run build:pages` and
 * `npm run preview:pages`):
 *
 *   QUILL_URL=http://localhost:4173/quill/ npm run smoke
 *
 * Launches Google Chrome, drives the real UI over the DevTools protocol,
 * creates a paper, adds a quote, searches, switches views, and deletes the
 * paper again. No extra npm dependencies. Uses a throwaway Chrome profile and
 * mock keychain, so it does not touch the macOS Keychain.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = process.env.QUILL_URL ?? 'http://127.0.0.1:4318';
const PORT = 9333;
const CHROME =
  process.env.CHROME_BIN ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SMOKE_DOI = '10.9999/smoke.2026';
const profile = await mkdtemp(path.join(tmpdir(), 'quill-smoke-'));

const checks = [];
const check = (name, condition) => {
  checks.push({ name, ok: Boolean(condition) });
  console.log(`${condition ? '✓' : '✗'} ${name}`);
  if (!condition) process.exitCode = 1;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apiPapers() {
  const response = await fetch(`${BASE}/api/papers`);
  if (!response.ok) throw new Error(`API returned ${response.status}`);
  return (await response.json()).papers;
}

async function deleteSmokePapers() {
  try {
    const papers = await apiPapers();
    for (const paper of papers) {
      if (paper.doi === SMOKE_DOI) {
        await fetch(`${BASE}/api/papers/${paper.id}`, { method: 'DELETE' });
      }
    }
  } catch {
    // Best effort.
  }
}

const healthResponse = await fetch(`${BASE}/api/health`).catch(() => null);
const health = healthResponse?.ok
  ? await healthResponse.json().catch(() => null)
  : null;
const staticDemo = health?.name !== 'quill';

if (!healthResponse?.ok && !staticDemo) {
  console.error(`Quill is not reachable at ${BASE}.`);
  process.exit(1);
}
if (staticDemo) {
  console.log('No Fastify API detected — running the static GitHub Pages demo flow.\n');
}

if (!staticDemo) await deleteSmokePapers();
const baseline = staticDemo ? 3 : (await apiPapers()).length;

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--password-store=basic',
    '--use-mock-keychain',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${PORT}`,
    '--window-size=1440,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function targetSocket() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`,
        { method: 'PUT' },
      );
      if (response.ok) {
        const target = await response.json();
        return target.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome is still starting.
    }
    await sleep(200);
  }
  throw new Error('Chrome DevTools endpoint did not become ready.');
}

let ws;
let chromeDone = false;
try {
  const socketUrl = await targetSocket();
  ws = new WebSocket(socketUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let messageId = 0;
  const pending = new Map();
  const eventWaiters = new Map();
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    if (message.method && eventWaiters.has(message.method)) {
      for (const resolve of eventWaiters.get(message.method)) resolve(message.params);
      eventWaiters.delete(message.method);
    }
  });

  const waitForEvent = (method, timeout = 20_000) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeout);
      const list = eventWaiters.get(method) ?? [];
      list.push((params) => {
        clearTimeout(timer);
        resolve(params);
      });
      eventWaiters.set(method, list);
    });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = (messageId += 1);
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ?? 'Evaluation failed',
      );
    }
    return result.result.value;
  };

  const run = async (script) => evaluate(`(async () => { ${script} })()`);

  await send('Runtime.enable');
  await send('Page.enable');
  const loaded = waitForEvent('Page.loadEventFired');
  const targetUrl = new URL(BASE);
  targetUrl.searchParams.set('smoke', String(Date.now()));
  await send('Page.navigate', { url: targetUrl.toString() });
  await loaded;
  await evaluate(`
    window.__q = {
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      async wait(fn, label, timeout = 8000) {
        const started = Date.now();
        while (Date.now() - started < timeout) {
          try { if (fn()) return true; } catch {}
          await this.sleep(100);
        }
        throw new Error('Timed out waiting for ' + label);
      },
      set(el, value) {
        if (!el) throw new Error('set: element not found');
        const proto = el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
        const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
        if (!descriptor?.set) throw new Error('set: no value setter for ' + el.tagName);
        descriptor.set.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      },
      select(el, value) {
        if (!el) throw new Error('select: element not found');
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, value);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      button(text, root = document) {
        const matches = [...root.querySelectorAll('button, a')];
        return (
          matches.find((el) => el.textContent.trim() === text) ??
          matches.find((el) => el.textContent.trim().startsWith(text))
        );
      },
      article(title) {
        return [...document.querySelectorAll('article')].find((el) => el.textContent.includes(title));
      },
    };
  `);

  await evaluate(
    `window.__q.wait(() => document.querySelectorAll('article').length === ${baseline}, 'papers', 20000)`,
  );
  check(
    'papers view renders the seeded library',
    (await evaluate(`document.querySelectorAll('article').length`)) === baseline,
  );

  // Global search
  await run(`
    const input = document.querySelector('input[aria-label="Global search"]');
    window.__q.set(input, 'jagged');
    await window.__q.wait(() => document.querySelectorAll('article').length === 1, 'search result');
  `);
  check(
    'global search narrows to the jagged-frontier paper',
    await evaluate(
      `document.body.innerText.includes('Jagged Technological Frontier') && document.querySelectorAll('article').length === 1`,
    ),
  );
  await run(`
    const input = document.querySelector('input[aria-label="Global search"]');
    window.__q.set(input, '');
    await window.__q.wait(() => document.querySelectorAll('article').length === ${baseline}, 'search reset');
  `);

  // Create a paper through the real modal
  await run(`
    if (!document.querySelector('#add-title')) window.__q.button('Add paper').click();
    await window.__q.wait(() => document.querySelector('#add-title'), 'add modal');
    await window.__q.sleep(250);
    window.__q.set(document.querySelector('#add-title'), 'Smoke Test Paper');
    window.__q.set(document.querySelector('#add-authors'), 'Casey Smoke; Robin Test');
    window.__q.set(document.querySelector('#add-journal'), 'Journal of Verification');
    window.__q.set(document.querySelector('#add-year'), '2026');
    window.__q.set(document.querySelector('#add-doi'), '${SMOKE_DOI}');
    window.__q.set(document.querySelector('#add-topics'), 'QA, Methods');
    window.__q.set(document.querySelector('#add-keywords'), 'smoke test, browser');
    window.__q.select(document.querySelector('#add-method'), 'Qualitative');
    window.__q.set(document.querySelector('#add-takeaway'), 'A paper created by the headless browser smoke test.');
    await window.__q.sleep(250);
    const save = [...document.querySelectorAll('button')].find((el) => el.textContent.trim() === 'Add to library');
    if (!save || save.disabled) throw new Error('Save button is not ready');
    save.click();
    await window.__q.wait(() => !document.querySelector('#add-title'), 'modal close');
    await window.__q.wait(() => document.querySelectorAll('article').length === ${baseline + 1}, 'new card');
  `);
  check(
    'add-paper modal saves and closes',
    (await evaluate(`document.querySelectorAll('article').length`)) === baseline + 1,
  );

  // Detail drawer + quote editor
  await run(`
    await window.__q.wait(() => window.__q.button('Add quote'), 'detail view');
    window.__q.button('Add quote').click();
    await window.__q.wait(
      () => document.querySelector('textarea[placeholder="Paste the exact quotation…"]'),
      'quote editor',
    );
    window.__q.set(
      document.querySelector('textarea[placeholder="Paste the exact quotation…"]'),
      'The smoke test quote proves the annotation pipeline works end to end.',
    );
    window.__q.set(document.querySelector('input[placeholder="p. 14 or Section 3.2"]'), 'p. 99');
    const editor = document.querySelector('textarea[placeholder="Paste the exact quotation…"]').closest('.card');
    window.__q.select(editor.querySelector('select'), 'Definition');
    window.__q.set(
      document.querySelector('input[placeholder="calibration, verification"]'),
      'verification, pipeline',
    );
    await window.__q.sleep(200);
    const buttons = [...document.querySelectorAll('button')].filter(
      (el) => el.textContent.trim() === 'Add quote',
    );
    buttons[buttons.length - 1].click();
    await window.__q.wait(
      () => document.body.innerText.includes('The smoke test quote proves'),
      'quote saved',
    );
  `);
  check(
    'quote editor saves and renders the quote in the detail drawer',
    await evaluate(
      `document.body.innerText.includes('The smoke test quote proves the annotation pipeline')`,
    ),
  );
  check(
    'detail drawer exposes APA, IEEE, and BibTeX citations',
    await evaluate(
      `['APA 7', 'IEEE', 'BibTeX'].every((label) => document.body.innerText.includes(label))`,
    ),
  );

  // Quotes feed and matrix
  await run(`
    window.__q.button('Library').click();
    await window.__q.wait(() => !window.__q.button('Library'), 'detail closed');
    window.__q.button('Quotes Feed').click();
    await window.__q.wait(
      () => document.body.innerText.includes('The smoke test quote proves'),
      'quote feed',
    );
  `);
  check(
    'quotes feed includes the new quote',
    await evaluate(`document.body.innerText.includes('The smoke test quote proves')`),
  );

  await run(`
    window.__q.button('Literature Matrix').click();
    await window.__q.wait(() => document.body.innerText.includes('Smoke Test Paper'), 'matrix');
  `);
  check(
    'literature matrix lists the new paper with methodology',
    await evaluate(
      `document.body.innerText.includes('Smoke Test Paper') && document.body.innerText.includes('Qualitative')`,
    ),
  );

  // Delete the smoke paper
  await run(`
    window.__q.button('Papers').click();
    await window.__q.wait(() => window.__q.article('Smoke Test Paper'), 'papers view');
    window.__q.article('Smoke Test Paper').click();
    await window.__q.wait(() => window.__q.button('Delete paper'), 'delete control');
    window.__q.button('Delete paper').click();
    await window.__q.wait(() => window.__q.button('Delete permanently'), 'delete confirm');
    window.__q.button('Delete permanently').click();
    await window.__q.wait(
      () => document.querySelectorAll('article').length === ${baseline},
      'paper removed',
    );
  `);
  check(
    'delete removes the paper and returns to the library',
    (await evaluate(`document.querySelectorAll('article').length`)) === baseline,
  );

  if (staticDemo) {
    const persisted = await evaluate(
      `Boolean(localStorage.getItem('quill-static-demo-v1'))`,
    );
    check('static demo persists library state in the browser', persisted);
    check(
      'cleanup leaves the demo library at its baseline size',
      (await evaluate(`document.querySelectorAll('article').length`)) === baseline,
    );
  } else {
    const remaining = await apiPapers();
    check('cleanup leaves the library at its baseline size', remaining.length === baseline);
  }
} finally {
  await deleteSmokePapers();
  ws?.close();
  if (!chromeDone) {
    chrome.kill('SIGTERM');
    chromeDone = true;
  }
  await sleep(300);
  await rm(profile, { recursive: true, force: true }).catch(() => undefined);
}

const failed = checks.filter((entry) => !entry.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} browser checks passed.`);
if (failed > 0) process.exitCode = 1;
