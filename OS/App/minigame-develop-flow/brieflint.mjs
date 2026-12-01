#!/usr/bin/env node
/* 任务书体检（brieflint · 2026-11-27 A 组#5 · 厂长批准）：体积/分段/重复长行——
   改 brief.mjs 前后各跑一遍（配合 brief-snapshot.mjs 快照），防提示词膨胀与重复段落。
   用法：node brieflint.mjs <brief.md> [more.md…]   ·   exit 0（报告工具，不设失败阈值；超 60KB 给提示） */
import fs from 'node:fs';

let exitCode = 0;
for (const file of process.argv.slice(2)) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { console.log('✗ 读不到：' + file); exitCode = 1; continue; }
  const bytes = Buffer.byteLength(text);
  const lines = text.split('\n');
  const sections = lines.filter((l) => /^## /.test(l)).length;
  /* 重复长行（≥60 字符且出现 ≥2 次——同一规则写两遍=膨胀信号） */
  const seen = new Map();
  for (const l of lines) { const k = l.trim(); if (k.length >= 60) seen.set(k, (seen.get(k) || 0) + 1); }
  const dups = [...seen.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  console.log('── ' + file.split('/').slice(-2).join('/'));
  console.log('   体积 ' + (bytes / 1024).toFixed(1) + ' KB · ' + lines.length + ' 行 · ' + sections + ' 个分段' + (bytes > 60 * 1024 ? '  ⚠ 超 60KB（查上游全文内联是否可改引用）' : ''));
  if (dups.length) {
    console.log('   重复长行 ' + dups.length + ' 条（≥2 次）：');
    for (const [k, n] of dups.slice(0, 5)) console.log('     ×' + n + ' ' + k.slice(0, 88));
  } else console.log('   重复长行 0 条');
}
process.exit(exitCode);
