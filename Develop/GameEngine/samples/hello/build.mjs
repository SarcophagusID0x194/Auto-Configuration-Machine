#!/usr/bin/env node
/* 把这个样例内联成一个网页：node samples/hello/build.mjs
   产物 game.html 是一个文件，双击就能玩。它由内联器拼出来，不要手改。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle, toHtml } from '../../skills/bundle/scripts/bundle.mjs';

// 读样例的数值表要直接跑 .ts，Node 会提示「这是实验特性」。这里用不着看它
process.removeAllListeners('warning');
const here = path.dirname(fileURLToPath(import.meta.url));
const { CFG } = await import('./src/game.ts');

const { code, files } = bundle(path.join(here, 'src', 'main.ts'));
const html = toHtml(code, { title: '点点方块', width: CFG.w, height: CFG.h });
const out = path.join(here, 'game.html');
fs.writeFileSync(out, html);
console.log(`game.html：${files.length} 个文件内联成一个，${(html.length / 1024).toFixed(1)} KB`);
