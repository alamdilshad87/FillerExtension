// node tools/icons.mjs  →  icons/icon*.png from the two SVG files
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from './chrome.mjs';
const c = await launch(), page = await c.open();
for (const [size, src] of [[16, 'logo'], [32, 'logo'], [48, 'logo'], [128, 'icon']]) { // the store wants a clear margin on the 128 one only
  await page.size(size, size);
  await page.go(`data:text/html,${encodeURIComponent(`<title>${size}</title><style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(`icons/${src}.svg`, 'utf8')}`)}`);
  writeFileSync(`icons/icon${size}.png`, await page.shot(null, true));
}
await c.close();
