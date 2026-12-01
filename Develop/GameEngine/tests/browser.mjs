/** 无头浏览器：起一个不带界面的 Chrome，给一套「打开页面、读状态、点、按键、截图、收报错」的口。
 *  样例和打样的端到端测试用它：逻辑在 Node 里测过了，这里验的是「拼成一个网页之后，在真浏览器里真的能玩」。
 *  本机没装 Chrome：openBrowser 返回 null，调用方跳过（不算错，和类型检查一个待遇）。
 *  只用 Node 自带的东西（22.4 起有全局 WebSocket），不装依赖。 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
export const findChrome = () => CANDIDATES.find((p) => fs.existsSync(p)) ?? null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 一个 CDP 连接：发消息、等回信、收事件 */
class Conn {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.waiting = new Map();
    this.listeners = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== undefined) {
        const w = this.waiting.get(msg.id);
        if (w) {
          this.waiting.delete(msg.id);
          if (msg.error) w.reject(new Error(`${msg.error.message}（${msg.error.data ?? ''}）`));
          else w.resolve(msg.result);
        }
      } else for (const fn of this.listeners) fn(msg);
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
  on(fn) {
    this.listeners.push(fn);
  }
}

export class Page {
  constructor(conn, sessionId, targetId) {
    this.conn = conn;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.errors = []; // 页面里的报错：没接住的异常、console.error、浏览器的错误日志
    conn.on((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') this.errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') this.errors.push(msg.params.entry.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')
        this.errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    });
  }

  /** 在页面里算一个表达式，把结果按值带回来 */
  async eval(expression) {
    const r = await this.conn.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, this.sessionId);
    if (r.exceptionDetails) throw new Error(`页面里算不了「${expression.slice(0, 60)}」：${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }

  /** 等到表达式为真。超时抛错，带上最后一次的值 */
  async until(expression, timeoutMs = 5000) {
    const end = Date.now() + timeoutMs;
    let last;
    while (Date.now() < end) {
      try {
        last = await this.eval(expression);
        if (last) return last;
      } catch {
        /* 页面还没准备好：接着等 */
      }
      await sleep(30);
    }
    throw new Error(`等了 ${timeoutMs} 毫秒，「${expression}」还是不成立。最后一次是：${JSON.stringify(last)}`);
  }

  /** 点一下：视口里的像素坐标（页面坐标） */
  async click(x, y) {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
      await this.conn.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, this.sessionId);
  }

  /** 按一下键 */
  async key(code) {
    const table = { ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'], ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], Space: [32, ' '] };
    const [vk, key] = table[code] ?? [0, code];
    await this.conn.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk }, this.sessionId);
    await this.conn.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }, this.sessionId);
  }

  /** 截图，存成 PNG */
  async shot(file) {
    const r = await this.conn.send('Page.captureScreenshot', { format: 'png' }, this.sessionId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }

  async close() {
    await this.conn.send('Target.closeTarget', { targetId: this.targetId });
  }
}

/** 起一个无头 Chrome。没装返回 null */
export async function openBrowser() {
  const bin = findChrome();
  if (!bin) return null;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ge-chrome-'));
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(50);
  if (!fs.existsSync(portFile)) {
    proc.kill();
    return null;
  }
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('连不上无头 Chrome')), { once: true });
  });
  const conn = new Conn(ws);
  return {
    /** 开一个页面并走进去 */
    page: async (url, { width = 480, height = 720 } = {}) => {
      const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
      const page = new Page(conn, sessionId, targetId);
      await conn.send('Page.enable', {}, sessionId);
      await conn.send('Runtime.enable', {}, sessionId);
      await conn.send('Log.enable', {}, sessionId);
      await conn.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
      const loaded = new Promise((resolve) => {
        const fn = (msg) => {
          if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') {
            conn.listeners.splice(conn.listeners.indexOf(fn), 1);
            resolve();
          }
        };
        conn.on(fn);
      });
      await conn.send('Page.navigate', { url }, sessionId);
      await loaded;
      return page;
    },
    close: async () => {
      ws.close();
      proc.kill();
      await sleep(100);
      fs.rmSync(profile, { recursive: true, force: true });
    },
  };
}
