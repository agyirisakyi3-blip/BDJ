import puppeteer from 'puppeteer';

const BASE = 'http://127.0.0.1:4173/';
const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(BASE + '#/admin', { waitUntil: 'networkidle2' });
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Accepter');
  if (btn) btn.click();
});
await new Promise((r) => setTimeout(r, 1500));
const text = await page.evaluate(() => document.getElementById('root').innerText.replace(/\s+/g, ' ').trim());
console.log('TEXT:', text.slice(0, 300));
console.log('ERRORS:', JSON.stringify(errors, null, 2));
await browser.close();
