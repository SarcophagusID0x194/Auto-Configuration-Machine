// 日志。机读的结构化日志：谁、第几步、说了什么。调试版全留，发布版只留警告和出错。
import type { Data, Level, Log, LogEntry } from './types.ts';

/** 把一个异常变成能进日志的数据。 */
export function errData(err: unknown): Data {
  const m = (err as { message?: unknown } | null | undefined)?.message;
  return { error: typeof m === 'string' ? m : String(err) };
}

export function createLog(debug: boolean, size: number, sink: ((e: LogEntry) => void) | undefined, step: () => number): Log {
  const buf: LogEntry[] = [];
  let errors = 0;
  const put = (level: Level, tag: string, msg: string, data?: Data): void => {
    if (!debug && (level === 'debug' || level === 'info')) return;
    const entry: LogEntry = { level, tag, msg, step: step(), ...(data === undefined ? {} : { data }) };
    if (buf.length >= size) buf.shift();
    buf.push(entry);
    if (level === 'error') errors++;
    if (sink) {
      // 往外送的口坏了，不能拖垮游戏
      try {
        sink(entry);
      } catch {
        /* 丢掉这一条 */
      }
    }
  };
  return {
    debug: (tag, msg, data) => put('debug', tag, msg, data),
    info: (tag, msg, data) => put('info', tag, msg, data),
    warn: (tag, msg, data) => put('warn', tag, msg, data),
    error: (tag, msg, data) => put('error', tag, msg, data),
    recent: () => [...buf],
    errorCount: () => errors,
  };
}
