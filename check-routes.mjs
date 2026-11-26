import puppeteer from 'puppeteer';

const BASE = 'http://127.0.0.1:4173/';
const OUT = 'C:/Users/BDJ CONSULTING/AppData/Local/Temp/opencode/';
const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });

async function accept(page) {
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Accepter');
    if (btn) btn.click();
  });
}

async function visit(page, route) {
  await page.goto(BASE + route, { waitUntil: 'networkidle2' });
  await accept(page);
  await new Promise((r) => setTimeout(r, 900));
  return page.evaluate(() => ({
    text: document.getElementById('root').innerText.replace(/\s+/g, ' ').trim().slice(0, 160),
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    inputs: [...document.querySelectorAll('input')].map((e) => e.placeholder || e.type),
  }));
}

const results = {};
for (const [label, vp] of [['desktop', { width: 1280, height: 900 }], ['mobile', { width: 390, height: 844, isMobile: true, hasTouch: true }], ['small', { width: 320, height: 568, isMobile: true, hasTouch: true }]]) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.setViewport(vp);
  results[label] = {};
  for (const route of ['#/', '#/login', '#/signup', '#/admin']) {
    results[label][route] = await visit(page, route);
    if (label === 'desktop' && route === '#/') await page.screenshot({ path: OUT + 'landing-desktop.png', fullPage: true });
    if (label === 'mobile' && route === '#/') await page.screenshot({ path: OUT + 'landing-mobile.png', fullPage: true });
    if (label === 'mobile' && route === '#/login') await page.screenshot({ path: OUT + 'login-mobile.png', fullPage: true });
  }
  results[label].errors = errors;
  await page.close();
}
console.log(JSON.stringify(results, null, 2));
await browser.close();
