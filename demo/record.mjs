// Records silent 1920x1080 screen clips of the live site for the video (docs/video-script.md).
// Uses the installed Chrome and a puppeteer-core that is already installed elsewhere (not a repo dependency):
// PUPPETEER_FROM points at the package.json of any folder that has it.
//   PUPPETEER_FROM=/path/to/package.json node demo/record.mjs [clip...]   → demo/raw/<clip>.webm
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(process.env.PUPPETEER_FROM ?? new URL('../../../reel/package.json', import.meta.url).pathname);
const puppeteer = require('puppeteer-core');
const SITE = process.env.SITE ?? 'https://6bg7wuhhwqhu5friajmvw7sapu0kdpze.lambda-url.us-east-1.on.aws';
const OUT = new URL('./raw/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// seconds since the clip started; assemble.mjs may cut the span between cutFrom and cutTo (e.g. a loader)
let t0 = 0, marks = {};
const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; };

// a drawn cursor, since headless Chrome renders none
const CURSOR = () => {
  const add = () => {
    document.body.style.zoom = '1.5';
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div');
    c.id = '__cur';
    c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;'
      + 'background:rgba(224,163,58,0.35);border:2px solid #E0A33A;z-index:2147483647;pointer-events:none;'
      + 'transform:translate(960px,1300px);transition:width .12s,height .12s,margin .12s';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    addEventListener('mousedown', () => { c.style.width = c.style.height = '14px'; c.style.margin = '-7px 0 0 -7px'; }, true);
    addEventListener('mouseup', () => { c.style.width = c.style.height = '22px'; c.style.margin = '-11px 0 0 -11px'; }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add();
};

let mouse = { x: 960, y: 1200 };
async function moveTo(page, sel, ms = 700) {
  const el = await page.waitForSelector(sel, { visible: true, timeout: 15000 });
  const b = await el.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    await page.mouse.move(mouse.x + (x - mouse.x) * e, mouse.y + (y - mouse.y) * e);
    await wait(16);
  }
  mouse = { x, y };
  return el;
}
async function click(page, sel, ms) {
  await moveTo(page, sel, ms);
  await wait(250);
  await page.mouse.down(); await wait(90); await page.mouse.up();
}
// smooth scroll so the target's top lands `offset` px below the viewport top
async function scrollTo(page, target, ms = 1800, offset = 90) {
  await page.evaluate(async (target, ms, offset) => {
    const y0 = scrollY;
    const y1 = typeof target === 'number' ? target
      : Math.max(0, document.querySelector(target).getBoundingClientRect().top + scrollY - offset);
    const t0 = performance.now();
    await new Promise((done) => {
      const step = (now) => {
        const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
        scrollTo(0, y0 + (y1 - y0) * e);
        t < 1 ? requestAnimationFrame(step) : done();
      };
      requestAnimationFrame(step);
    });
  }, target, ms, offset);
}

const CLIPS = {
  // part 2: home, featured graves, typing a repo
  async home(page) {
    await page.goto(SITE + '/', { waitUntil: 'networkidle0' });
    await wait(1800);
    await scrollTo(page, '#graves-h', 2200, 140);
    await moveTo(page, 'a[href="/autopsy/request/request"]', 900);
    await wait(1800);
    await scrollTo(page, 0, 1600);
    await click(page, 'input[placeholder="request/request"]', 800);
    await page.keyboard.type('request/request', { delay: 95 });
    await wait(500);
    await click(page, 'form button[type="submit"]', 600);
    await page.waitForSelector('#cert-h', { visible: true, timeout: 20000 });
    await wait(3000);
  },
  // part 3: the certificate
  async certificate(page) {
    await page.goto(SITE + '/autopsy/request/request', { waitUntil: 'networkidle0' });
    await page.waitForSelector('#cert-h', { visible: true });
    await scrollTo(page, '#cert-h', 900, 160);
    await wait(2500);
    await moveTo(page, 'section[aria-labelledby="cert-h"] dd.text-crimson-text', 900);
    await wait(2500);
    await moveTo(page, 'section[aria-labelledby="cert-h"] li', 900);
    await wait(2000);
    await scrollTo(page, 'section[aria-labelledby="cert-h"] h2', 1800, 420);
    await moveTo(page, 'section[aria-labelledby="cert-h"] h2', 900);
    await wait(4000);
  },
  // part 4: plan, quarantine, then "Raise the dead"
  async plan(page) {
    await page.goto(SITE + '/autopsy/request/request', { waitUntil: 'networkidle0' });
    await page.waitForSelector('#plan-h', { visible: true });
    await scrollTo(page, '#plan-h', 2000, 90);
    await wait(2500);
    const h = await page.evaluate(() => {
      const s = document.querySelector('section[aria-labelledby="plan-h"]');
      return s.getBoundingClientRect().height + s.getBoundingClientRect().top + scrollY - innerHeight + 60;
    });
    await scrollTo(page, h, 9000);
    await wait(2500);
    await scrollTo(page, '#cert-h', 2000, 160);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Raise the dead');
      b.scrollIntoView({ block: 'center' });
    });
    await wait(600);
    await click(page, '::-p-text(Raise the dead)', 900);
    await wait(6000);
  },
  // part 5: the Kiro spec tabs and the kit
  async spec(page) {
    await page.goto(SITE + '/autopsy/request/request', { waitUntil: 'networkidle0' });
    await page.waitForSelector('#spec-h', { visible: true });
    await scrollTo(page, '#spec-h', 2200, 90);
    await wait(2000);
    const tabs = await page.$$('[role="tab"]');
    for (let i = 0; i < tabs.length; i++) {
      await click(page, `[role="tablist"] [role="tab"]:nth-of-type(${i + 1})`, 700);
      await wait(i === 2 ? 3500 : 2200);
    }
    await click(page, '[role="tablist"] [role="tab"]:nth-of-type(3)', 700);
    await wait(800);
    await page.evaluate(() => document.querySelector('[role="tabpanel"] pre, [role="tabpanel"]').scrollBy({ top: 500, behavior: 'smooth' }));
    await wait(2500);
    await scrollTo(page, 'section[aria-labelledby="kit-h"]', 2200, 300);
    await moveTo(page, '::-p-text(Download kit (.zip))', 900);
    await wait(3000);
  },
  // part 6 (variant B): the sandbox
  async sandbox(page) {
    await page.goto(SITE + '/sandbox', { waitUntil: 'networkidle0' });
    await wait(1500);
    await click(page, '::-p-text(Load a haunted sample)', 900);
    await wait(1800);
    mark('cutFrom'); // a short part can jump from the loaded sample straight to the certificate
    // at 1.5x zoom the submit button sits below the fold
    await scrollTo(page, 'form button[type="submit"]', 1200, 600);
    await wait(400);
    await click(page, 'form button[type="submit"]', 800);
    await page.waitForSelector('#cert-h', { visible: true, timeout: 30000 });
    mark('cutTo');
    await wait(1000);
    await scrollTo(page, '#cert-h', 1200, 160);
    await wait(4000);
  },
};

const which = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CLIPS);
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--force-color-profile=srgb', '--hide-scrollbars', '--window-size=1920,1080'],
});
try {
  for (const name of which) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(CURSOR);
    mouse = { x: 960, y: 1200 };
    const rec = await page.screencast({ path: `${OUT}${name}.webm` });
    t0 = Date.now(); marks = {};
    try { await CLIPS[name](page); } finally { await rec.stop(); }
    writeFileSync(`${OUT}${name}.json`, JSON.stringify(marks));
    await page.close();
    console.log('recorded', name);
  }
} finally {
  await browser.close();
}
