import { chromium } from 'playwright';

export async function launch({ headless = true } = {}) {
  // Full Chromium in new-headless mode (not the stripped headless shell), so
  // style/layout/paint follow the same pipeline as desktop Chrome.
  return chromium.launch({
    channel: 'chromium',
    headless,
    args: ['--js-flags=--expose-gc', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
  });
}

export async function openPage(browser, url, { cpuThrottle = 1, waitForApp = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e?.stack ?? e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const cdp = await context.newCDPSession(page);
  if (cpuThrottle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
  await page.goto(url, { waitUntil: 'load' });
  if (waitForApp) await page.waitForFunction(() => document.querySelector('#app')?.firstElementChild != null);
  return { context, page, cdp, errors };
}
