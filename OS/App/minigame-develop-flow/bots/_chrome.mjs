/* 常驻测试浏览器（2026-11-28 事故根治）：
   事故=bot 即兴 spawn 有头 Chrome（独立临时 profile）从不收割 → 堆 300+ 进程 → swap 打爆整机卡死；
   且每个独立 profile 首启都弹 macOS 钥匙串（「找不到用于存储 Chrome 的钥匙串」）。
   本模块给产线唯一入口：固定 profile + --use-mock-keychain（永不弹钥匙串）+ 固定端口 + 探活复用——
   浏览器进程常驻，每次验证=开一个 tab → 测完关 tab（浏览器留着）；用户手动关掉 → 下次探活失败自动重启。
   两个实例：EYES（无头，量数/体检——静态截图不弹窗）与 LIVE（有头，动态三闸——018 实证无头 rAF 停摆）。
   口语「清测试浏览器」= pkill 两实例（下次使用自动重启，自愈）。 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const EYES_PORT = 9777;                       // 无头常驻（_eyes 量数 / drawcheck / _study 静态段）
export const LIVE_PORT = 9778;                       // 有头常驻（autoplay 动态三闸 / _study 参考件实开）
export const EYES_PROFILE = path.join(os.tmpdir(), 'mg-eyes-home');   // 固定 profile：建一次钥匙串条目就不再弹
export const LIVE_PROFILE = path.join(os.tmpdir(), 'mg-live-home');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 组 spawn 参数。extra 由调用方追加（--headless / --window-size 等） */
export function chromeArgs(port, profile, extra = []) {
  return ['--remote-debugging-port=' + port, '--user-data-dir=' + profile,
    '--use-mock-keychain',            // 根治钥匙串弹窗（macOS Safe Storage，自动化标准旗标）
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
    ...extra, 'about:blank'];
}

/** 探活：端口活着=复用（不新开）；死了=拉起并等调试口就绪（8s）。返回 { reused, port } */
export async function ensureChrome(chromePath, port, profile, extra = []) {
  let up = false;
  try { up = (await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { /* 不在，拉起 */ }
  if (up) return { reused: true, port };
  const child = spawn(chromePath, chromeArgs(port, profile, extra), { stdio: 'ignore', detached: true });
  child.unref();
  for (let i = 0; i < 80 && !up; i++) {
    try { up = (await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { await sleep(100); }
  }
  if (!up) throw new Error('Chrome 调试口 ' + port + ' 没起来（8 秒）');
  return { reused: false, port };
}

/** 关掉本端口调试面下的所有 tab（保留浏览器进程本身）——试玩收尾用；浏览器留常驻 */
export async function closeAllTabs(port) {
  try {
    const list = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2000) })).json();
    for (const t of list) {
      if (t.type !== 'page') continue;
      if (/^devtools/.test(t.url)) continue;
      await fetch('http://127.0.0.1:' + port + '/json/close/' + t.id, { signal: AbortSignal.timeout(2000) }).catch(() => {});
    }
  } catch { /* 浏览器不在=没有 tab 可关 */ }
}
