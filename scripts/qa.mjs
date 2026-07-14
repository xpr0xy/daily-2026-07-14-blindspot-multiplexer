import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
await mkdir('captures', { recursive: true });
const browser = await chromium.launch({ headless: true });
const failures = [];

async function inspect(page, label) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  await page.goto(base, { waitUntil: 'networkidle' });
  const title = await page.title();
  if (title !== 'Blindspot Multiplexer') failures.push(`${label}: wrong page title ${title}`);
  await page.waitForTimeout(4200);
  const layout = await page.evaluate(() => {
    const interactive = [...document.querySelectorAll('button, [role="button"]')]
      .filter((element) => getComputedStyle(element).display !== 'none')
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { name: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 30), w: rect.width, h: rect.height };
      });
    const textCutoffs = [...document.querySelectorAll('strong, span, small, output')]
      .filter((element) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2;
      })
      .map((element) => element.textContent?.trim().slice(0, 40));
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      interactive,
      textCutoffs,
      canvas: { width: document.querySelector('canvas')?.width, height: document.querySelector('canvas')?.height },
    };
  });
  if (layout.scrollWidth > layout.innerWidth + 1) failures.push(`${label}: horizontal scroll ${layout.scrollWidth}/${layout.innerWidth}`);
  for (const item of layout.interactive) {
    if (item.w < 44 || item.h < 44) failures.push(`${label}: small target ${item.name} ${item.w}x${item.h}`);
  }
  if (layout.textCutoffs.length) failures.push(`${label}: text cutoff ${layout.textCutoffs.join(', ')}`);
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  if (!focused || focused === 'BODY') failures.push(`${label}: keyboard focus failed`);
  await page.keyboard.press('KeyX');
  const offline = await page.locator('.monitor.offline').count();
  if (offline < 1) failures.push(`${label}: outage injection did not change state`);
  await page.keyboard.press('KeyR');
  const restored = await page.locator('.monitor.offline').count();
  if (restored !== 0) failures.push(`${label}: restore did not change state`);
  await page.locator('#gain').click();
  const gain = await page.locator('#gain-out').textContent();
  if (gain === '72%') failures.push(`${label}: gain control did not change readout`);
  failures.push(...errors.map((error) => `${label}: ${error}`));
  return layout;
}

const desktop = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const desktopLayout = await inspect(desktop, 'desktop');
await desktop.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
await desktop.waitForTimeout(300);
await desktop.screenshot({ path: 'captures/hero.png', fullPage: false });

const mobile = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 });
const mobileLayout = await inspect(mobile, 'mobile');
await mobile.screenshot({ path: 'captures/mobile.png', fullPage: false });

await browser.close();
console.log(JSON.stringify({ desktop: desktopLayout, mobile: mobileLayout, failures }, null, 2));
if (failures.length) process.exit(1);
