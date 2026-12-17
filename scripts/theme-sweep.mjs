// Records what colors Chrome actually computes on every page, so a color rewrite
// can be shown to have changed nothing.
//
//   node scripts/theme-sweep.mjs capture --root <dir> --out <dir> [--pages a,b] [--theme none|light|dark]
//        [--force-theme light|dark] [--saved light|dark] [--no-js] [--block <path>] [--jobs n]
//   node scripts/theme-sweep.mjs compare <outA> <outB> [--ignore "<selector>"] [--subset] [--accept-block]
//   node scripts/theme-sweep.mjs first-frame --root <dir> [--pages a,b] [--theme light|dark] [--saved light|dark|none]
//   node scripts/theme-sweep.mjs shots --root <dir> --out <dir> [--pages a,b] [--theme ...] [--force-theme ...] [--block <path>]   needs ffmpeg
//   node scripts/theme-sweep.mjs contrast --root <dir> (--theme light|dark | --force-theme light|dark) [--pages a,b]
//   node scripts/theme-sweep.mjs shots-diff <outA> <outB>      needs ffmpeg
//
// capture writes one file per page x width x motion x state. A line is
// `domPath|values` or `domPath::pseudo|values`, the values in the order of PROPS.
// `meta[theme-color]|...` records the browser-bar color. `#el` lines carry an
// element's attributes, only so compare can match --ignore; they are not compared.
// compare wants two different directories, captured with the same options, of the
// same pages (--subset: the pages both have). manifest.json is written last: no manifest, no capture.
//
// --accept-block: the only way to compare a --block capture with an unblocked
// one. Only the block option may differ, and compare says that it did.
//
// first-frame records data-theme in the page's first animation frame, for every
// device appearance x saved choice, and checks it against theme.js's resolve.
//
// Before reading, each page is scrolled to its end and back, so that every
// reveal-on-scroll block is in its shown state.
//
// A capture that cannot be trusted fails instead of being written: a page that
// does not answer 200, a same-origin file that is missing, a scripted state that
// did not happen, or two snapshots 250 ms apart that differ.
//
// --force-theme sets <html data-theme> before any script of the page runs, so the
// themed CSS can be looked at without theme.js. It is recorded like --theme.
//
// contrast reads, for every visible element with text of its own, its computed
// color against the ground its ancestors' background-colors make, at every width
// (and, on the homepages, in every scripted state). A ratio under 4.5 (3.0 for
// large text: 24px, or 18.66px and bold) is printed as `page | width | domPath |
// fg | bg | ratio | text`. Text over a gradient, an image or a video, or itself
// painted with a gradient, has no single ground: it is listed as `manual` to be
// judged on a screenshot.
//
// Exit: 0 ok, 1 compare found a difference, contrast a ratio or first-frame a mismatch, 2 the tool could not do its job.
// Plain Node 22+, no dependencies; Google Chrome from CHROME_PATH or /Applications.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync,
  writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { parseArgs as nodeParseArgs } from 'node:util';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke',
  'stop-color', 'flood-color', 'caret-color', 'text-decoration-color', 'column-rule-color',
  '-webkit-text-fill-color', '-webkit-text-stroke-color', 'accent-color', 'color-scheme', 'opacity', 'filter',
  'backdrop-filter', 'mask-image', 'scrollbar-color', '-webkit-tap-highlight-color'];
const PSEUDOS = ['', '::before', '::after', '::placeholder', '::marker', '::selection'];
const WIDTHS = { 375: 812, 768: 1024, 1440: 900 };
const MOTIONS = ['no-preference', 'reduce'];
const HOMEPAGES = ['index.html', 'en/index.html'];
const SETTLE_MS = 1500;

// The least lines a capture file may have: an empty capture compares equal.
const MIN_LINES = 500;
// Pages that are complete with fewer: six lines per element, and they have under
// 84 elements. Each floor sits just under the page's size at origin/main with
// --no-js, which is the smaller capture (no consent banner).
const SMALL_PAGES = { '404.html': 180, 'contact.html': 300, 'en/contact.html': 300, 'academy/wellbeing.html': 450,
  'en/terms.html': 480, 'academy.html': 480 };

// --- Arguments ------------------------------------------------------------

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const needs = { capture: ['root', 'out'], compare: [], shots: ['root', 'out'], 'shots-diff': [], contrast: ['root'],
    'first-frame': ['root'] };
  if (!Object.hasOwn(needs, command)) throw new Error(`usage: theme-sweep.mjs ${Object.keys(needs).join('|')} ...`);
  const text = { type: 'string' };
  const flag = { type: 'boolean' };
  const options = {
    capture: { root: text, out: text, pages: text, theme: text, 'force-theme': text, saved: text, 'no-js': flag, block: text,
      jobs: text },
    compare: { ignore: text, subset: flag, 'accept-block': flag },
    'first-frame': { root: text, pages: text, theme: text, saved: text, jobs: text },
    shots: { root: text, out: text, pages: text, theme: text, 'force-theme': text, block: text, jobs: text },
    contrast: { root: text, pages: text, theme: text, 'force-theme': text, jobs: text },
    'shots-diff': {},
  }[command];
  const { values, positionals } = nodeParseArgs({ args: rest, options, allowPositionals: true, strict: true });
  for (const name of needs[command]) if (!values[name]) throw new Error(`${command}: --${name} is required`);
  const wanted = command === 'compare' || command === 'shots-diff' ? 2 : 0;
  if (positionals.length !== wanted) throw new Error(`${command}: expected ${wanted} directories, got ${positionals.length}`);
  const oneOf = (name, allowed) => {
    if (values[name] !== undefined && !allowed.includes(values[name]))
      throw new Error(`--${name} is one of ${allowed.join(', ')}`);
  };
  oneOf('theme', command === 'first-frame' ? ['light', 'dark'] : ['none', 'light', 'dark']);
  oneOf('saved', command === 'first-frame' ? ['light', 'dark', 'none'] : ['light', 'dark']);
  oneOf('force-theme', ['light', 'dark']);
  if (command === 'contrast' && [values.theme ?? 'none', values['force-theme'] ?? 'none'].filter((v) => v !== 'none').length !== 1)
    throw new Error('contrast: give exactly one of --theme light|dark and --force-theme light|dark');
  const jobs = Number(values.jobs ?? 4);
  if (!Number.isInteger(jobs) || jobs < 1) throw new Error('--jobs is a positive integer');
  const pages = values.pages?.split(',').map((page) => page.trim()).filter(Boolean);
  if (pages && !pages.length) throw new Error('--pages is empty');
  return { command, positionals, root: values.root, out: values.out, pages,
    // first-frame runs both appearances unless one is named.
    theme: command === 'first-frame' ? values.theme : values.theme ?? 'none',
    forceTheme: values['force-theme'], saved: values.saved, noJs: values['no-js'] ?? false, block: values.block, jobs, ignore: values.ignore,
    subset: values.subset ?? false, acceptBlock: values['accept-block'] ?? false };
}

// --- Pages and the static server -------------------------------------------

// `html:1>body:1>div:2`: the position among siblings of the same tag, so that an
// added <link> or <script> moves nothing else. Runs in the page as well as here.
export function domPathOf(element) {
  const parts = [];
  for (let el = element; el; el = el.parentElement) {
    let n = 1;
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) if (s.localName === el.localName) n++;
    parts.unshift(`${el.localName}:${n}`);
  }
  return parts.join('>');
}

// Every *.html that is deployed: not in a dot directory, not in .vercelignore.
function servedPages(root) {
  const ignoreFile = join(root, '.vercelignore');
  const ignored = (existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '')
    .split('\n').map((line) => line.trim().replace(/^\/|\/$/g, '')).filter((line) => line && !line.startsWith('#'));
  return readdirSync(root, { recursive: true })
    .map((file) => file.split(sep).join('/'))
    .filter((file) => file.endsWith('.html') && !/(^|\/)(\.|node_modules\/)/.test(file))
    .filter((file) => !ignored.some((entry) => file === entry || file.startsWith(`${entry}/`)))
    .sort();
}

// The address Vercel's cleanUrls gives the page.
const urlOf = (page) => '/' + page.replace(/\.html$/, '').replace(/(^|\/)index$/, '');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

async function startServer(root) {
  const base = resolve(root);
  const missing = new Set();
  const isFile = (path) => existsSync(path) && statSync(path).isFile();
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const send = (status, type, body) => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      response.end(body);
    };
    if (path === '/__blank') return send(200, TYPES['.html'], '<!doctype html><title>blank</title>');
    // No hero video: whether it plays, and which copy is fading, depends on timing.
    if (/\.(mp4|webm)$/.test(path)) return send(404, 'text/plain', '');
    const target = join(base, path);
    const inside = !relative(base, target).startsWith('..');
    const file = inside && [target, `${target}.html`, join(target, 'index.html')].find(isFile);
    if (!file) {
      // Vercel's own script exists only on Vercel.
      if (!path.startsWith('/_vercel/')) missing.add(path);
      return send(404, 'text/plain', 'not found');
    }
    send(200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
  });
  await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    missing,
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}

// --- Chrome ----------------------------------------------------------------

function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const listeners = new Set();
  let next = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id === undefined) { for (const listener of listeners) listener(message); return; }
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    clearTimeout(call.timer);
    if (message.error) call.fail(new Error(`${call.method}: ${message.error.message}`));
    else call.done(message.result);
  });
  socket.addEventListener('close', () => {
    for (const call of pending.values()) { clearTimeout(call.timer); call.fail(new Error(`${call.method}: Chrome closed`)); }
    pending.clear();
  });
  const cdp = {
    send(method, params = {}, sessionId) {
      return new Promise((done, fail) => {
        const id = ++next;
        const timer = setTimeout(() => { pending.delete(id); fail(new Error(`${method}: no answer in 60 s`)); }, 60000);
        pending.set(id, { done, fail, method, timer });
        socket.send(JSON.stringify({ id, method, params, sessionId }));
      });
    },
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
  return new Promise((done, fail) => {
    socket.addEventListener('open', () => done(cdp));
    socket.addEventListener('error', () => fail(new Error('cannot connect to Chrome')));
  });
}

const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

// Runs work(cdp) against a throwaway Chrome, and stops that Chrome however it ends.
async function withChrome(work) {
  const profile = mkdtempSync(join(tmpdir(), 'theme-sweep-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((done) => { chrome.once('exit', done); chrome.once('error', done); });
  const interrupted = () => { chrome.kill('SIGKILL'); rmSync(profile, { recursive: true, force: true }); process.exit(2); };
  for (const signal of STOP_SIGNALS) process.once(signal, interrupted);
  try {
    const url = await new Promise((done, fail) => {
      let log = '';
      const timer = setTimeout(() => fail(new Error(`Chrome did not start: ${log}`)), 30000);
      chrome.stderr.on('data', (chunk) => {
        log = (log + chunk).slice(-4000);
        const found = /DevTools listening on (ws:\/\/\S+)/.exec(log);
        if (found) { clearTimeout(timer); done(found[1]); }
      });
      chrome.once('error', (error) => { clearTimeout(timer); fail(error); });
      chrome.once('exit', () => { clearTimeout(timer); fail(new Error(`Chrome exited: ${log}`)); });
    });
    const cdp = await connect(url);
    try { return await work(cdp); } finally { await cdp.send('Browser.close').catch(() => {}); }
  } finally {
    const timer = setTimeout(() => chrome.kill('SIGKILL'), 5000);
    if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill();
    await exited;
    clearTimeout(timer);
    for (const signal of STOP_SIGNALS) process.off(signal, interrupted);
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

// Runs before the page's own scripts, when the document may not have its <html>
// yet: then the attribute is set the moment the parser creates it.
export const forceThemeScript = (theme) => `(() => {
  const set = () => { document.documentElement.dataset.theme = ${JSON.stringify(theme)}; };
  if (document.documentElement) return set();
  const watch = new MutationObserver(() => { if (document.documentElement) { watch.disconnect(); set(); } });
  watch.observe(document, { childList: true });
})();`;

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// Opens one page in a profile of its own (so consent and storage are fresh),
// waits for load plus SETTLE_MS, and runs work(tab).
async function withPage(cdp, server, options, job, work) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  let off = () => {};
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    let loaded;
    let blocked = 0;
    off = cdp.on((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Page.loadEventFired') loaded?.();
      if (message.method === 'Network.loadingFailed' && message.params.blockedReason === 'inspector') blocked++;
    });
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate',
        { expression, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const navigate = async (url) => {
      const load = new Promise((done, fail) => {
        const timer = setTimeout(() => fail(new Error(`${url}: no load event in 30 s`)), 30000);
        loaded = () => { clearTimeout(timer); done(); };
      });
      load.catch(() => {});
      const { errorText } = await send('Page.navigate', { url });
      if (errorText) throw new Error(`${url}: ${errorText}`);
      await load;
    };

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',
      { width: job.width, height: WIDTHS[job.width], deviceScaleFactor: 1, mobile: job.width < 768 });
    // Always emulated: headless Chrome otherwise takes the Mac's own appearance,
    // so `none` is light, the web's default, on any machine at any hour.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: job.motion },
      { name: 'prefers-color-scheme', value: options.theme === 'dark' ? 'dark' : 'light' }] });
    if (options.forceTheme)
      await send('Page.addScriptToEvaluateOnNewDocument',
        { source: forceThemeScript(options.forceTheme) });
    if (options.noJs) await send('Emulation.setScriptExecutionDisabled', { value: true });
    if (options.initScript) await send('Page.addScriptToEvaluateOnNewDocument', { source: options.initScript });
    if (options.block) {
      await send('Network.enable');
      await send('Network.setBlockedURLs', { urls: [options.block.startsWith('*') ? options.block : `*${options.block}`] });
    }
    if (options.saved) {
      await navigate(`${server.origin}/__blank`);
      await evaluate(`localStorage.setItem('mx_theme', ${JSON.stringify(options.saved)})`);
    }
    await navigate(server.origin + urlOf(job.page));
    const status = await evaluate(`performance.getEntriesByType('navigation')[0].responseStatus`);
    if (status !== 200) throw new Error(`${job.page}: answered ${status}`);
    await pause(SETTLE_MS);
    // Without scripts nothing is hidden, and no frame callback would ever run.
    if (!options.noJs) await evaluate(`(${revealAll})()`);
    const result = await work({ send, evaluate });
    return { result, blocked };
  } finally {
    off();
    await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
}

// --- In the page ------------------------------------------------------------

// Jumps every animation and transition to its end. An endless one stops at 0.
// Scroll-driven ones are left alone: the page is not scrolled.
function finishAnimations() {
  for (const animation of document.getAnimations()) {
    if (animation.timeline !== document.timeline) continue;
    if (animation.effect?.getComputedTiming().iterations === Infinity) { animation.pause(); animation.currentTime = 0; }
    else animation.finish();
  }
}

// Pages reveal blocks as they scroll into view, and whether one near the fold has
// been revealed at load depends on when the fonts arrived. Scrolling through once
// reveals them all; the page is then left at the top.
async function revealAll() {
  const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await document.fonts.ready;
  const step = Math.floor(innerHeight / 3);
  for (let y = 0; y < document.documentElement.scrollHeight; y += step) { scrollTo({ top: y, behavior: 'instant' }); await frame(); }
  scrollTo({ top: 0, behavior: 'instant' });
  await frame();
}

// Chrome keeps a ::selection style it computed earlier, say halfway through a
// transition, and hands it out again. A new rule on every element, different at
// every read, makes it compute all of them anew.
function restyle() {
  const sheet = new CSSStyleSheet();
  window.__sweepRead = (window.__sweepRead ?? 0) + 1;
  sheet.replaceSync(`*, ::before, ::after, ::selection { --sweep-read: ${window.__sweepRead}; }`);
  document.adoptedStyleSheets = [sheet];
}

export function snapshot(props, pseudos) {
  const lines = [];
  const skip = ['script', 'style', 'link', 'meta', 'template', 'title', 'base'];
  for (const el of [document.documentElement, document.body, ...document.body.querySelectorAll('*')]) {
    if (skip.includes(el.localName)) continue;
    const path = domPathOf(el);
    const attributes = {};
    for (const { name, value } of el.attributes) if (name !== 'style') attributes[name] = value.length > 120 ? null : value;
    lines.push(`#el ${path} ${JSON.stringify(attributes)}`);
    for (const pseudo of pseudos) {
      const style = getComputedStyle(el, pseudo || null);
      lines.push(`${path}${pseudo}|${props.map((prop) => style.getPropertyValue(prop)).join('|')}`);
    }
  }
  // In <head>, so not reached above; it colors the browser's own bar.
  const themeColors = [...document.querySelectorAll('meta[name="theme-color" i]')].map((meta) =>
    [meta.getAttribute('media'), meta.getAttribute('content')].filter(Boolean).join(' '));
  lines.push(`meta[theme-color]|${themeColors.join('|') || 'none'}`);
  return lines.join('\n') + '\n';
}

// Each scripted state: what to do, and how to tell that it happened.
const STATES = {
  idle: null,
  'answered-wrong': `document.querySelector('.qcard .qopt:not([data-correct="1"])').click();
    !!document.querySelector('.qcard.answered .qopt.bad')`,
  'answered-right': `document.querySelector('.qcard .qopt[data-correct="1"]').click();
    !!document.querySelector('.qcard.answered .qopt.sel')`,
  'menu-open': `document.querySelector('[data-mq-burger]').click();
    getComputedStyle(document.getElementById('mobileMenu')).display === 'flex'`,
  'faq-open': `document.querySelectorAll('details.faq-item > summary').forEach((s) => s.click());
    document.querySelectorAll('details.faq-item[open]').length > 0`,
};

function statesFor(page, width, noJs) {
  if (!HOMEPAGES.includes(page)) return ['idle'];
  // Without scripts only the native <details> still does anything.
  if (noJs) return ['idle', 'faq-open'];
  return Object.keys(STATES).filter((state) => state !== 'menu-open' || width === 375);
}

async function capturePage(tab, job) {
  const act = STATES[job.state];
  // eval, so that a state is a few statements whose last one says it worked.
  if (act && !(await tab.evaluate(`eval(${JSON.stringify(act)})`))) throw new Error(`${job.state} did not happen`);
  const read = `(() => { ${domPathOf}; (${finishAnimations})(); (${restyle})(); return (${snapshot})(${JSON.stringify(PROPS)}, ${JSON.stringify(PSEUDOS)}); })()`;
  let before = await tab.evaluate(read);
  for (let attempt = 0; attempt < 12; attempt++) {
    await pause(250);
    const after = await tab.evaluate(read);
    if (after === before) return after;
    before = after;
  }
  throw new Error('the page never stopped changing');
}

// --- capture and shots ------------------------------------------------------

function pagesOf(options) {
  const served = servedPages(options.root);
  if (!served.length) throw new Error(`${options.root}: no pages`);
  for (const page of options.pages ?? []) if (!served.includes(page)) throw new Error(`${page}: not a served page`);
  return options.pages ?? served;
}

// Removes this tool's earlier output from a directory, the manifest first, so
// that nothing stale is left to read. Nothing else is touched: --out may hold
// robots.txt or an image of the site's.
function clearOutput(out, pattern) {
  if (!existsSync(out)) return;
  rmSync(join(out, 'manifest.json'), { force: true });
  for (const file of readdirSync(out)) if (pattern.test(file)) rmSync(join(out, file));
}

const CAPTURE_FILE = /\.(375|768|1440)\.(no-preference|reduce)\.[a-z-]+\.txt$/;
const SHOT_FILE = /\.(375|1440)\.reduce\.png$/;

const fileStem = (job) => [job.page.replace(/\.html$/, '').replaceAll('/', '__'), job.width, job.motion, job.state]
  .filter(Boolean).join('.');

async function runJobs(options, jobs, work) {
  const server = await startServer(options.root);
  let blocked = 0;
  try {
    await withChrome(async (cdp) => {
      let at = 0;
      let failed = false;
      const worker = async () => {
        while (!failed && at < jobs.length) {
          const job = jobs[at++];
          try {
            const done = await withPage(cdp, server, { ...options, ...job.options }, job, (tab) => work(tab, job));
            blocked += done.blocked;
          } catch (error) {
            failed = true;
            throw new Error(`${fileStem(job)}: ${error.message}`);
          }
        }
      };
      const results = await Promise.allSettled(Array.from({ length: options.jobs }, worker));
      const failure = results.find((result) => result.status === 'rejected');
      if (failure) throw failure.reason;
    });
    if (server.missing.size) throw new Error(`files the pages ask for are missing: ${[...server.missing].join(', ')}`);
    if (options.block && !blocked) throw new Error(`--block ${options.block} blocked nothing`);
  } finally {
    await server.close();
  }
}

async function capture(options) {
  const pages = pagesOf(options);
  const jobs = pages.flatMap((page) => Object.keys(WIDTHS).map(Number).flatMap((width) => MOTIONS.flatMap((motion) =>
    statesFor(page, width, options.noJs).map((state) => ({ page, width, motion, state })))));
  mkdirSync(options.out, { recursive: true });
  const files = {};
  let done = 0;
  await runJobs(options, jobs, async (tab, job) => {
    const name = `${fileStem(job)}.txt`;
    const text = await capturePage(tab, job);
    writeFileSync(join(options.out, name), text);
    files[name] = job.page;
    if (++done % 50 === 0 || done === jobs.length) console.log(`captured ${done}/${jobs.length}`);
  });
  const { theme, forceTheme, saved, noJs, block } = options;
  writeFileSync(join(options.out, 'manifest.json'),
    JSON.stringify({ pages, files, options: { theme, forceTheme, saved, noJs, block } }, null, 1) + '\n');
  console.log(`${jobs.length} files of ${pages.length} pages in ${options.out}`);
}

// Chrome closes or hangs on one picture of a very tall page (a homepage at 375px
// is about 19,000px), so a page is taken in pieces and stacked.
const TILE = 4000;

export function tilesFor(height, max = TILE) {
  if (!Number.isInteger(height) || height < 1) throw new Error(`not a page height: ${height}`);
  return Array.from({ length: Math.ceil(height / max) }, (_, i) => ({ y: i * max, height: Math.min(max, height - i * max) }));
}

async function screenshot(tab, width, path) {
  const { cssContentSize } = await tab.send('Page.getLayoutMetrics');
  const parts = mkdtempSync(join(tmpdir(), 'theme-sweep-tiles-'));
  try {
    const files = [];
    for (const { y, height } of tilesFor(Math.ceil(cssContentSize.height))) {
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
        clip: { x: 0, y, width, height, scale: 1 } });
      files.push(join(parts, `${files.length}.png`));
      writeFileSync(files.at(-1), Buffer.from(data, 'base64'));
    }
    if (files.length === 1) return writeFileSync(path, readFileSync(files[0]));
    const stack = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...files.flatMap((file) => ['-i', file]),
      '-filter_complex', `vstack=inputs=${files.length}`, '-frames:v', '1', path], { encoding: 'utf8' });
    if (stack.error || stack.status !== 0) throw new Error(`ffmpeg: ${stack.error?.message ?? stack.stderr}`);
  } finally {
    rmSync(parts, { recursive: true, force: true });
  }
}

async function shots(options) {
  const jobs = pagesOf(options).flatMap((page) => [375, 1440].map((width) => ({ page, width, motion: 'reduce' })));
  mkdirSync(options.out, { recursive: true });
  await runJobs(options, jobs, async (tab, job) => {
    await tab.evaluate(`(${finishAnimations})()`);
    await screenshot(tab, job.width, join(options.out, `${fileStem(job)}.png`));
  });
  console.log(`${jobs.length} screenshots in ${options.out}`);
}

// --- contrast ---------------------------------------------------------------

// WCAG 2 contrast of two opaque [r, g, b] colors.
export function contrastRatio(a, b) {
  const lum = (rgb) => {
    const [r, g, b2] = rgb.map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// [r, g, b, a] of a computed color, or null for one this does not read.
export function parseColor(text) {
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(String(text).trim());
  if (!m) return null;
  const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
  return [Number(m[1]), Number(m[2]), Number(m[3]), alpha];
}

// `over` composited onto the opaque `under`.
export function composite(over, under) {
  const a = over[3];
  return [0, 1, 2].map((i) => over[i] * a + under[i] * (1 - a));
}

// The least ratio text of this size and weight needs.
export const neededRatio = (fontSize, fontWeight) => (fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700) ? 3 : 4.5);

// In the page: every visible element with text of its own, its color, and the
// grounds behind it from the nearest ancestor out, or why it has none.
function readText() {
  const out = [];
  const docWidth = document.documentElement.scrollWidth;
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
  for (const el of document.body.querySelectorAll('*')) {
    if (['script', 'style', 'noscript', 'template', 'svg', 'title', 'option'].includes(el.localName) || el.closest('svg')) continue;
    const text = ownText(el);
    if (!text) continue;
    const rect = el.getBoundingClientRect();
    if (!el.getClientRects().length || rect.width <= 1 || rect.height <= 1) continue;
    if (rect.bottom + scrollY <= 0 || rect.right <= 0 || rect.left >= docWidth) continue;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible') continue;
    let opacity = 1;
    for (let a = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
    if (opacity === 0) continue;
    const grounds = [];
    let manual = null;
    let veil = null;
    if (style.backgroundClip === 'text' || style.webkitBackgroundClip === 'text') manual = 'gradient text';
    for (let a = el; a && !manual; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (a.matches('[data-mq-hero], .hero') && a.querySelector('.hero-overlay')) {
        // The video is behind the hero's overlay: the overlay's stops are the
        // ground, over whatever frame plays. judge takes the worst frame.
        manual = 'hero';
        veil = getComputedStyle(a.querySelector('.hero-overlay') ?? a).backgroundImage;
        break;
      }
      // A gradient of colors is a ground: each of its stops is judged.
      if (s.backgroundImage !== 'none' && !/url\(|image-set|element\(/.test(s.backgroundImage)) {
        grounds.push({ gradient: s.backgroundImage });
        grounds.push(s.backgroundColor);
        continue;
      }
      if (s.backgroundImage !== 'none') {
        const name = a === el ? 'itself' : a.localName + (typeof a.className === 'string' && a.className.trim() ? '.' + a.className.trim().split(/\s+/)[0] : '');
        manual = `${name} has a background-image`;
        break;
      }
      if (['video', 'img', 'canvas'].includes(a.localName)) { manual = 'media'; break; }
      grounds.push(s.backgroundColor);
      // An opaque ground hides everything behind it.
      if (/^rgb\(/.test(s.backgroundColor)) break;
    }
    out.push({ path: domPathOf(el), text: text.replace(/\s+/g, ' ').slice(0, 40), color: style.color,
      fill: style.webkitTextFillColor, fontSize: parseFloat(style.fontSize), fontWeight: Number(style.fontWeight) || 400,
      opacity, grounds, manual, veil, scheme: getComputedStyle(document.documentElement).colorScheme });
  }
  return out;
}

// The finding for one element read by readText, or null when it passes.
export function judge(item) {
  const fg = parseColor(item.fill && parseColor(item.fill)?.[3] !== 0 ? item.fill : item.color);
  if (item.manual && item.manual !== 'hero') return { manual: item.manual };
  if (!fg) return { manual: `unread color ${item.color}` };
  // Every ground the text can stand on: a gradient layer multiplies them by its stops.
  const ratioOn = (under) => {
    let candidates = [under];
    for (const layer of [...item.grounds].reverse()) {
      const layers = typeof layer === 'string' ? [layer]
        : [...layer.gradient.matchAll(/rgba?\([^)]*\)|transparent/g)].map((m) => (m[0] === 'transparent' ? 'rgba(0, 0, 0, 0)' : m[0]));
      const colors = layers.map(parseColor);
      if (!colors.length || colors.some((c) => !c)) return null;
      const next = new Map();
      for (const ground of candidates)
        for (const color of colors) {
          const mixed = color[3] > 0 ? composite(color, ground) : ground;
          next.set(mixed.map(Math.round).join(','), mixed);
        }
      candidates = [...next.values()];
    }
    let worst = null;
    for (const ground of candidates) {
      const text = composite([fg[0], fg[1], fg[2], fg[3] * item.opacity], ground);
      const ratio = contrastRatio(text, ground);
      if (!worst || ratio < worst.ratio) worst = { ratio, text, ground };
    }
    return worst;
  };
  const needed = neededRatio(item.fontSize, item.fontWeight);
  if (item.manual === 'hero') {
    // Each veil stop over a black and over a white frame; the dot grid and other
    // faint layers (alpha under 0.5) are texture, not ground.
    const stops = [...String(item.veil).matchAll(/rgba?\([^)]*\)/g)].map((m) => parseColor(m[0])).filter((c) => c && c[3] >= 0.5);
    if (!stops.length) return { manual: 'hero (no veil read)' };
    const worst = Math.min(...stops.flatMap((stop) => [[0, 0, 0], [255, 255, 255]].map((frame) => ratioOn(composite(stop, frame))?.ratio ?? 0)));
    const hex = '#' + fg.slice(0, 3).map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase();
    return { manual: `hero, ${hex}${fg[3] < 1 ? `@${fg[3]}` : ''}${item.opacity < 1 ? ` opacity ${item.opacity}` : ''}, worst frame ${Math.round(worst * 100) / 100}${worst < needed ? ` < ${needed} LOW` : ''}` };
  }
  // The canvas, under everything: dark when the page says color-scheme dark.
  const canvas = /dark/.test(item.scheme ?? '') && !/light/.test(item.scheme ?? '') ? [18, 18, 18] : [255, 255, 255];
  const found = ratioOn(canvas);
  if (!found) return { manual: `unread ground ${JSON.stringify(item.grounds)}` };
  if (found.ratio >= needed) return null;
  const hex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase();
  return { fg: hex(found.text), bg: hex(found.ground), ratio: Math.round(found.ratio * 100) / 100, needed };
}

async function contrast(options) {
  const pages = pagesOf(options);
  const jobs = pages.flatMap((page) => Object.keys(WIDTHS).map(Number).flatMap((width) =>
    statesFor(page, width, false).map((state) => ({ page, width, motion: 'reduce', state }))));
  const failures = new Map();
  const manual = new Map();
  await runJobs(options, jobs, async (tab, job) => {
    const act = STATES[job.state];
    if (act && !(await tab.evaluate(`eval(${JSON.stringify(act)})`))) throw new Error(`${job.state} did not happen`);
    await tab.evaluate(`(${finishAnimations})()`);
    await pause(300);
    const items = await tab.evaluate(`(() => { ${domPathOf}; return (${readText})(); })()`);
    for (const item of items) {
      const found = judge(item);
      if (!found) continue;
      const where = `${job.page} | ${job.width}${job.state === 'idle' ? '' : ` ${job.state}`} | ${item.path}`;
      if (found.manual) {
        const key = `${job.page}|${item.path}`;
        if (!manual.has(key)) manual.set(key, `manual   ${where} | ${found.manual} | ${item.text}`);
      } else {
        const key = `${job.page}|${item.path}|${found.fg}|${found.bg}`;
        if (!failures.has(key))
          failures.set(key, `${where} | ${found.fg} | ${found.bg} | ${found.ratio} < ${found.needed} | ${item.text}`);
      }
    }
  });
  for (const line of [...manual.values()].sort()) console.log(line);
  for (const line of [...failures.values()].sort()) console.log(line);
  console.log(`${failures.size} ratio findings, ${manual.size} manual, ${jobs.length} views of ${pages.length} pages`);
  return failures.size ? 1 : 0;
}

// --- first-frame ------------------------------------------------------------

// Registered before the page's own scripts, so it is the first callback of the
// first frame: what data-theme says then is what is painted first.
const FIRST_FRAME = `requestAnimationFrame(() => {
  window.__firstFrame = document.documentElement.dataset.theme ?? 'unset';
});`;

// theme.js's own resolve, loaded against an empty page.
function themeResolver(source) {
  const document = { readyState: 'loading', documentElement: { lang: 'he', dataset: {} }, querySelector: () => null,
    querySelectorAll: () => [], getElementById: () => null, addEventListener() {} };
  const window = { addEventListener() {} };
  vm.runInNewContext(source, { window, document });
  return window.MeduxaTheme.resolve;
}

export function firstFrameCases(source, { theme, saved }) {
  const resolveTheme = themeResolver(source);
  return (theme ? [theme] : ['light', 'dark']).flatMap((device) => (saved ? [saved] : ['none', 'light', 'dark'])
    .map((value) => ({ device, saved: value, expected: resolveTheme(value === 'none' ? null : value, device === 'dark') })));
}

async function firstFrame(options) {
  const cases = firstFrameCases(readFileSync(join(options.root, 'theme.js'), 'utf8'), options);
  const jobs = pagesOf(options).flatMap((page) => cases.map((one) => ({ page, width: 1440, motion: 'no-preference', ...one,
    options: { theme: one.device, saved: one.saved === 'none' ? undefined : one.saved, initScript: FIRST_FRAME } })));
  const lines = [];
  let mismatches = 0;
  await runJobs(options, jobs, async (tab, job) => {
    const got = (await tab.evaluate('window.__firstFrame')) ?? 'no frame';
    if (got !== job.expected) mismatches++;
    lines[jobs.indexOf(job)] =
      `${job.page} | ${job.device} | ${job.saved} | ${job.expected} | ${got}${got === job.expected ? '' : '   MISMATCH'}`;
  });
  console.log('page | device | saved | expected | got');
  for (const line of lines) console.log(line);
  console.log(`${mismatches} mismatches in ${jobs.length} loads`);
  return mismatches ? 1 : 0;
}

// --- compare ----------------------------------------------------------------

// The part of CSS --ignore understands: a list of compound selectors.
function selectorMatcher(selector) {
  const part = /^(?:([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:=(["']?)([^"'\]]*)\5)?\])/;
  const compounds = selector.split(',').map((compound) => {
    const tests = [];
    let rest = compound.trim();
    if (!rest) throw new Error(`--ignore: empty selector in ${selector}`);
    while (rest) {
      const found = part.exec(rest);
      if (!found) throw new Error(`--ignore: only tag, #id, .class and [attr] are understood, not ${compound.trim()}`);
      const [all, tag, id, className, attribute, , value] = found;
      if (tag) tests.push((name) => name === tag);
      else if (id) tests.push((name, attributes) => attributes.id === id);
      else if (className) tests.push((name, attributes) => (attributes.class ?? '').split(/\s+/).includes(className));
      else tests.push((name, attributes) =>
        Object.hasOwn(attributes, attribute) && (value === undefined || attributes[attribute] === value));
      rest = rest.slice(all.length);
    }
    return tests;
  });
  return (tag, attributes) => compounds.some((tests) => tests.every((test) => test(tag, attributes)));
}

// The compared lines of a capture file. An ignored element and everything inside
// it is dropped, and its later siblings are numbered as if it were never there.
function comparedLines(text, ignored) {
  const all = text.split('\n').filter(Boolean);
  if (!ignored) return all.filter((line) => !line.startsWith('#el '));
  const renamed = new Map(); // old path -> new path, or null when ignored
  const counts = new Map();
  const lines = [];
  for (const line of all) {
    if (line.startsWith('#el ')) {
      const space = line.indexOf(' ', 4);
      const path = line.slice(4, space);
      const cut = path.lastIndexOf('>');
      const tag = path.slice(cut + 1, path.lastIndexOf(':'));
      const parent = cut === -1 ? '' : renamed.get(path.slice(0, cut));
      if (parent === null || ignored(tag, JSON.parse(line.slice(space + 1)))) { renamed.set(path, null); continue; }
      const sibling = `${parent}>${tag}`;
      counts.set(sibling, (counts.get(sibling) ?? 0) + 1);
      renamed.set(path, `${parent ? `${parent}>` : ''}${tag}:${counts.get(sibling)}`);
      continue;
    }
    const path = line.slice(0, line.indexOf('|')).split('::')[0];
    // The theme-color line belongs to no element and stays as it is.
    const to = renamed.has(path) ? renamed.get(path) : path;
    if (to !== null) lines.push(to + line.slice(path.length));
  }
  return lines;
}

// The options that change what is captured. `none` is captured as light.
const capturedAs = ({ theme, forceTheme, saved, noJs, block } = {}) =>
  ({ theme: theme === 'dark' ? 'dark' : 'light', forceTheme: forceTheme ?? null, saved: saved ?? null, noJs: !!noJs,
    block: block ?? null });

// Every reason two captures are not proven equal. Empty means equal.
export function compareCaptures(dirA, dirB, { ignore, subset = false, acceptBlock = false, floors = SMALL_PAGES } = {}) {
  const ignored = ignore ? selectorMatcher(ignore) : null;
  const read = (dir) => {
    const path = join(dir, 'manifest.json');
    if (!existsSync(path)) throw new Error(`${dir}: no manifest.json, the capture did not finish`);
    return JSON.parse(readFileSync(path, 'utf8'));
  };
  const a = read(dirA);
  const b = read(dirB);
  const problems = [];
  const wrong = (file, reason) => problems.push({ file, reason });
  if (realpathSync(dirA) === realpathSync(dirB)) wrong(dirA, 'the same directory twice proves nothing');
  const [how, other] = [a, b].map((manifest) => capturedAs(manifest.options));
  let accepted = false;
  for (const key of Object.keys(how))
    if (how[key] !== other[key] && key === 'block' && acceptBlock) accepted = true;
    else if (how[key] !== other[key]) wrong('manifest.json', `${key} differs: ${how[key]} and ${other[key]}`);
  const pages = a.pages.filter((page) => b.pages.includes(page));
  const alone = [...a.pages, ...b.pages].filter((page) => !pages.includes(page));
  if (alone.length && !subset)
    wrong('manifest.json', `pages in only one capture: ${alone.join(', ')} (--subset compares the rest)`);
  for (const page of pages)
    if (![a, b].every((manifest) => Object.values(manifest.files).includes(page))) wrong(page, 'listed, but has no files');
  const names = [...new Set([...Object.keys(a.files), ...Object.keys(b.files)])]
    .filter((name) => pages.includes(a.files[name] ?? b.files[name])).sort();
  if (!names.length) wrong('manifest.json', 'nothing to compare');
  // A file's name is its page, width, motion and state, so a name that one side
  // lacks is a hole in that side's matrix.
  for (const name of names) {
    const paths = [join(dirA, name), join(dirB, name)];
    const page = a.files[name] ?? b.files[name];
    const absent = [a, b].findIndex((manifest, i) => !manifest.files[name] || !existsSync(paths[i]));
    if (absent !== -1) { wrong(name, `missing in ${[dirA, dirB][absent]}`); continue; }
    const [left, right] = paths.map((path) => comparedLines(readFileSync(path, 'utf8'), ignored));
    const size = Math.min(left.length, right.length);
    const floor = floors[page] ?? MIN_LINES;
    if (size < floor) { wrong(name, `only ${size} lines, at least ${floor} expected`); continue; }
    if (!size) { wrong(name, 'nothing left to compare'); continue; }
    let count = Math.abs(left.length - right.length);
    let first = null;
    for (let i = 0; i < size; i++)
      if (left[i] !== right[i]) { count++; first ??= i; }
    if (!count) continue;
    first ??= size;
    problems.push({ file: name, reason: `${count} lines differ`, count, example: [left[first], right[first]] });
  }
  return { problems, files: names.length, pages: pages.length, skipped: alone.length, accepted };
}

// The first line says where; then only the properties that differ.
function describe([left, right]) {
  if (left === undefined || right === undefined) return `    ${(left ?? right).split('|')[0]} is in one capture only`;
  const a = left.split('|');
  const b = right.split('|');
  if (a[0].startsWith('meta[')) return `    A ${left}\n    B ${right}`;
  if (a[0] !== b[0]) return `    A ${a[0]}\n    B ${b[0]}`;
  const changed = PROPS.flatMap((prop, i) => (a[i + 1] === b[i + 1] ? [] : [`      ${prop}: ${a[i + 1]} -> ${b[i + 1]}`]));
  return [`    ${a[0]}`, ...changed.slice(0, 4)].join('\n');
}

function compare(options) {
  const { problems, files, pages, skipped, accepted } = compareCaptures(...options.positionals,
    { ignore: options.ignore, subset: options.subset, acceptBlock: options.acceptBlock });
  if (accepted) console.log('block differs (accepted)');
  for (const [index, problem] of problems.entries()) {
    console.log(`DIFFERS  ${problem.file}: ${problem.reason}`);
    if (problem.example && index < 10) console.log(describe(problem.example));
  }
  const note = skipped && options.subset ? `, ${skipped} pages skipped (only in one capture)` : '';
  console.log(`${problems.length ? `${problems.length} problems in` : 'same    '} ${files} files of ${pages} pages${note}`);
  return problems.length ? 1 : 0;
}

function shotsDiff(options) {
  const [dirA, dirB] = options.positionals;
  const names = [...new Set([dirA, dirB].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith('.png'))))].sort();
  if (!names.length) throw new Error('no screenshots');
  const out = join(dirB, 'diff');
  mkdirSync(out, { recursive: true });
  let failed = 0;
  for (const name of names) {
    const [a, b] = [join(dirA, name), join(dirB, name)];
    const ffmpeg = (filter, output) => spawnSync('ffmpeg', ['-hide_banner', '-y', '-i', a, '-i', b, '-lavfi', filter, ...output],
      { encoding: 'utf8' });
    const psnr = ffmpeg('[0:v]format=rgb24[a];[1:v]format=rgb24[b];[a][b]psnr', ['-f', 'null', '-']);
    if (psnr.error) throw new Error(`ffmpeg: ${psnr.error.message}`);
    const value = /average:(\S+)/.exec(psnr.stderr)?.[1];
    const diff = value && ffmpeg('[0:v]format=rgb24[a];[1:v]format=rgb24[b];[a][b]blend=all_mode=difference',
      ['-frames:v', '1', join(out, name)]);
    if (!value || diff.status !== 0) { failed++; console.log(`FAILED   ${name}: missing, or the two sizes differ`); continue; }
    console.log(`PSNR ${value.padEnd(10)} ${name}`);
  }
  console.log(`difference images in ${out}`);
  return failed ? 1 : 0;
}

async function main() {
  const argv = process.argv.slice(2);
  // Before anything can fail: a capture that stops early, even on a mistyped flag,
  // must not leave the last one there to be compared.
  if (argv[0] === 'capture' || argv[0] === 'shots') {
    const { values } = nodeParseArgs({ args: argv.slice(1), options: { out: { type: 'string' } }, strict: false });
    if (typeof values.out === 'string') clearOutput(values.out, argv[0] === 'capture' ? CAPTURE_FILE : SHOT_FILE);
  }
  const options = parseArgs(argv);
  if (options.command === 'compare') return compare(options);
  if (options.command === 'shots-diff') return shotsDiff(options);
  if (options.command === 'contrast') return contrast(options);
  if (options.command === 'first-frame') return firstFrame(options);
  await (options.command === 'capture' ? capture(options) : shots(options));
  return 0;
}

// realpath: import.meta.url already is one, argv[1] may be a symlink.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  main().then((code) => { process.exitCode = code; }, (error) => { console.error(error.message); process.exitCode = 2; });
