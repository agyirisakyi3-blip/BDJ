import puppeteer from 'puppeteer';

const BASE = 'http://127.0.0.1:4173/';
const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto(BASE + '#/', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Accepter');
  if (btn) btn.click();
});
const rows = [];
for (const width of [320, 360, 390, 480, 600, 700, 760, 780, 800, 820, 840, 900, 1024, 1120, 1280]) {
  await page.setViewport({ width, height: 900 });
  await new Promise((r) => setTimeout(r, 250));
  const m = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    hero: (() => { const el = document.querySelector('.school-landing-hero'); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
  }));
  rows.push({ width, ...m, overflow: m.scrollWidth > m.innerWidth + 1 });
}
console.log(JSON.stringify(rows, null, 1));
await browser.close();
