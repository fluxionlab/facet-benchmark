// Interaction helpers. Every action is a *real* input event dispatched by the
// browser (Playwright -> CDP Input domain), never a call into app code.

export const click = (selector) =>
  Object.assign(
    async (page) => {
      await page.click(selector);
    },
    { anchor: 'click' },
  );

export const press = (selector, key) =>
  Object.assign(
    async (page) => {
      // In measured runs the selector is null: focusing happens in `prepare`.
      if (selector) await page.focus(selector);
      await page.keyboard.press(key);
    },
    { anchor: 'keydown' },
  );

export const typeText = (selector, text) => async (page) => {
  await page.focus(selector);
  for (const ch of text) await page.keyboard.press(ch);
};

export const repeat = (n, ...steps) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(...steps);
  return out;
};

export async function runSteps(page, steps) {
  for (const step of steps) {
    await step(page);
    await settle(page);
  }
}

/** Wait until the browser has produced a frame after pending work. */
export async function settle(page) {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))),
  );
}
