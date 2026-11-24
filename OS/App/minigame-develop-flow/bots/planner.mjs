#!/usr/bin/env node
/** 策划官（planner）· 板载 worker：读 Run 需求 → 产出 docs/gdd.md（玩法/数值/美术清单/验收标准）
 *  调用：node planner.mjs --stage <步骤目录> --run <run目录>（cwd = 步骤 work/） */
import fs from 'node:fs';
import path from 'node:path';
import { gddText, gameConfig, writeFiles } from './_lib.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));

/* 「无设定」模板需要 AI 通道（2026-11-18）：板载保底按模板基线参数化，自由玩法没有基线——明确拒单，不产出换皮 GDD */
if ((meta.genre || '') === 'none') {
  console.error('[planner] 板载保底不含「无设定」模板——自由设计请把策划官绑定到 OpenMausBot（发起面板「岗位绑定」可改）');
  process.exit(2);
}

const cfg = gameConfig(meta);
/* 原始输入附录（发起表单 refs/ 材料）：整理进 GDD 的「用户原始输入」章——诚实标注为待消化材料
   （refs 双布局：新=WorkSpace/refs；旧=Run 根 refs/） */
const wsRefs = path.join(runDir, 'WorkSpace', 'refs');
const refsDir = fs.existsSync(wsRefs) ? wsRefs : path.join(runDir, 'refs');
let refAppendix = '';
try {
  const files = fs.readdirSync(refsDir).sort();
  if (files.length) {
    const parts = ['## 用户原始输入（发起人提交——整理依据，未消化的原样材料）', ''];
    for (const f of files) {
      if (f.endsWith('.md')) parts.push('### ' + f.replace('.md', ''), ...fs.readFileSync(path.join(refsDir, f), 'utf8').split(/\r?\n/).slice(0, 24), '');
      else parts.push('- 配图：refs/' + f);
    }
    refAppendix = parts.join('\n');
  }
} catch { /* 无 refs 目录 */ }
const gdd = gddText({ ...meta, cfg }) + (refAppendix ? '\n' + refAppendix : '');
writeFiles(process.cwd(), {
  'docs/gdd.md': gdd,
  'result.md': ['## 策划官 · 交付说明', '', '- 产物：`docs/gdd.md`（' + gdd.split('\n').length + ' 行）', '- 模板：' + meta.template_name + ' · 难度 ' + meta.difficulty + ' · 主题 ' + meta.theme, '- 数值基线：帧间隔 ' + cfg.speed + 'ms / 网格 ' + cfg.grid + 'px', ''].join('\n'),
});
console.log('[planner] gdd 完成：' + meta.title + '（' + meta.template_name + '）→ docs/gdd.md');

/** 平铺 YAML 读取（run.yaml 由控制台生成：键: 值 每行一条） */
export function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
