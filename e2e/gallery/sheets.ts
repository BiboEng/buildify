import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';

const SHOTS = '.screens/gallery';
const SHEETS = '.screens/sheets';
const SHOT_WIDTH = 300;

/** Puts every state of one screen side by side, so they can be compared at a glance. */
export default async function makeSheets() {
  const files = readdirSync(SHOTS)
    .filter((file) => file.endsWith('.png'))
    .sort();
  const screens = new Map<string, string[]>();
  for (const file of files) {
    const screen = file.split('--')[0] ?? file;
    screens.set(screen, [...(screens.get(screen) ?? []), file]);
  }

  rmSync(SHEETS, { recursive: true, force: true });
  mkdirSync(SHEETS, { recursive: true });
  const browser = await chromium.launch();
  await Promise.all(
    [...screens].map(async ([screen, shots]) => {
      const page = await browser.newPage({ deviceScaleFactor: 1.5 });
      const figures = shots.map((file) => {
        const data = readFileSync(path.join(SHOTS, file)).toString('base64');
        const name = file.replace('.png', '').split('--').slice(1).join(', ');
        return `<figure><figcaption>${name}</figcaption><img src="data:image/png;base64,${data}"></figure>`;
      });
      const columns = Math.min(6, shots.length);
      await page.setViewportSize({ width: columns * (SHOT_WIDTH + 12) + 12, height: 400 });
      await page.setContent(`<style>
        body { margin: 0; padding: 12px; background: #9a9a9a; font: 14px sans-serif;
          display: grid; grid-template-columns: repeat(${columns}, ${SHOT_WIDTH}px); gap: 12px; align-items: start; }
        figure { margin: 0 } figcaption { padding: 0 0 4px } img { width: 100%; display: block }
      </style>${figures.join('')}`);
      await page.screenshot({ path: path.join(SHEETS, `${screen}.png`), fullPage: true });
      await page.close();
    }),
  );
  await browser.close();
  console.log(`${files.length} pictures of ${screens.size} screens are in ${SHEETS}/`);
}
