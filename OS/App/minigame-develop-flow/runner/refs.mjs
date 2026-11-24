/* 参考源（确定性活归 local-exec，大脑不必有网）：URL 行开工即预抓成 refs/ 快照；
   本地项目路径不抓取，由 brief 装配提升为「参考源·必读」段让策划官实地抽取 */
import fs from 'node:fs';
import path from 'node:path';

/** refs 目录定位（双布局：新=WorkSpace/refs；旧=Run 根 refs/） */
export function refsDirOf(ctx) {
  return fs.existsSync(path.join(ctx.WS, 'refs')) ? path.join(ctx.WS, 'refs') : ctx.S('refs');
}

/** 粗去 HTML：剥 script/style/注释/标签 + 常见实体 + 空白折叠（零依赖快照够用，非完整渲染） */
export function htmlToText(html) {
  let s = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  s = s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' }[m] || m));
  return s.split(/\n+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').slice(0, 8000);
}

/** 开工即扫 refs/*.md 的 URL 行预抓成 refs/web-NN.md 快照；失败写失败注记（禁大脑虚构）；幂等：重启续跑不重抓 */
export async function primeRefs(ctx) {
  const refsDir = refsDirOf(ctx);
  let files; try { files = fs.readdirSync(refsDir).filter((f) => f.endsWith('.md')); } catch { return; }
  let n = 0;
  for (const f of files) {
    const txt = fs.readFileSync(path.join(refsDir, f), 'utf8');
    const urls = [...txt.matchAll(/https?:\/\/[^\s，。；,()（）【】]+/g)].map((m) => m[0].replace(/[），。；]+$/, ''));
    for (const url of urls) {
      n += 1;
      const dest = path.join(refsDir, 'web-' + String(n).padStart(2, '0') + '.md');
      if (fs.existsSync(dest)) continue;   // 幂等：runner 重启续跑不重抓
      let body;
      try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 12000);
        const res = await fetch(url, { signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (minigame-factory; ref-fetch)' } });
        clearTimeout(t);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        body = htmlToText(await res.text());
        if (!body) throw new Error('页面无可抽正文');
      } catch (e) {
        body = '（抓取失败：' + String(e?.message || e) + '——按用户其余描述理解，不得虚构该网页内容）';
      }
      fs.writeFileSync(dest, '# 网页快照 · ' + url + '\n\n> runner 开工时预抓（local-exec）。快照可能不完整：抽不准的点写进 GDD「待确认」节，不虚构。\n\n' + body + '\n');
      fs.appendFileSync(ctx.S('events.ndjson'), JSON.stringify({ ts: new Date().toISOString(), kind: 'note', text: '参考源预抓：' + url + ' → ' + path.basename(dest) }) + '\n');
    }
  }
}

/** 参考源分流：refs 文本里的有效本地路径 token（含 `~/` 展开）→ 去重集合；非路径行当描述文字 */
export function collectLocalRefPaths(refsDir, files) {
  const local = new Set();
  for (const f of files.filter((x) => x.endsWith('.md'))) {
    for (const raw of fs.readFileSync(path.join(refsDir, f), 'utf8').split(/\r?\n/)) {
      for (const tok of raw.trim().split(/[\s，。；;：:（）()【\]】"']+/)) {
        const p = tok.replace(/^~(?=\/)/, () => process.env.HOME || '~');
        if (p.startsWith('/') && p.length > 2) { try { fs.accessSync(p); local.add(p); } catch { /* 非有效路径，当描述文字 */ } }
      }
    }
  }
  return local;
}
