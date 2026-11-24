/* 对象扩展槽（2026-11-23 厂长拍板「每个运行对象提供可编辑的拾取名字」+「内部增加扩展链接，逻辑要独立，可扩充可修改」）：
   游戏里每个运行对象按「这一类」有一个稳定的对象键（如 松树 / 纸蝙蝠 / hud_hearts），键上挂各辅助系统的链接。

   本模块独立——只管「对象键 → 扩展链接」的登记、合并、读写、通知，不认识钩子也不认识游戏：
   - 辅助系统（拾取 / 资源台 / 以后新增的…）各自向它注册（E.use），彼此不耦合：扩充=再登记一个；修改=只动那一个系统的登记；
   - 钩子是可选依赖方：出候选时问它要「改过的名字 / 是否仍可拾取」；本模块不在（老产物）钩子照常工作；
   - 表由宿主（调改台前端）从 Run 档案载入、写回；发布版不注入本模块，这些链接随之消失。
   注意：源码在模板字符串里，正则不能带反斜杠（会被吃掉）。 */
export const EXT_SRC = `
(function () {
  if (window.__PG_EXT__) return;
  var E = window.__PG_EXT__ = { table: {}, systems: {}, order: [], onChange: null };
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var emit = function (why, kind, system) { if (typeof E.onChange === 'function') { try { E.onChange(why, kind, system); } catch (e) {} } };
  /** 登记一个辅助系统：sys = { label 中文名, fields: { 字段名: { label, type: 'text' | 'bool' } } }。重复登记=更新说明，不动数据 */
  E.use = function (name, sys) {
    if (!E.systems[name]) E.order.push(name);
    E.systems[name] = Object.assign({ name: name, label: name, fields: {} }, sys || {});
    return E;
  };
  /** 整表载入（宿主发来）：{ 对象键: { 系统名: { 字段: 值 }, _meta: {…} } } */
  E.load = function (table) { E.table = (table && typeof table === 'object') ? table : {}; emit('load', null, null); return E; };
  /** 某类在某个系统上的链接（没有=null） */
  E.get = function (kind, system) { var k = E.table[kind]; return (k && has(k, system) && k[system]) ? k[system] : null; };
  /** 某类的全部链接（只读视图，只含已登记的系统） */
  E.view = function (kind) { var out = {}, k = E.table[kind]; if (!k) return out; for (var i = 0; i < E.order.length; i++) if (has(k, E.order[i])) out[E.order[i]] = k[E.order[i]]; return out; };
  /** 合并写入（字段级）：值传 null=删该字段；data 传 false=删该系统整段 */
  E.patch = function (kind, system, data) {
    if (!kind || !system || !E.systems[system]) return null;
    var k = E.table[kind] || (E.table[kind] = {});
    if (data === false) { delete k[system]; if (!Object.keys(k).length) delete E.table[kind]; emit('patch', kind, system); return null; }
    var rec = k[system] || (k[system] = {});
    for (var f in (data || {})) { if (!has(data, f)) continue; if (data[f] === null) delete rec[f]; else rec[f] = data[f]; }
    emit('patch', kind, system);
    return rec;
  };
  /** 见到一类对象（钩子每出一个候选调一次）：记下自动名、类型、首次出现时间、出现次数——资源台靠它把对象列全。不发通知 */
  E.meet = function (cand, count) {   /* count=false：只是枚举登记（游戏一启动就把所有类报上来），不计出现次数 */
    if (!cand || !cand.kind) return;
    var k = E.table[cand.kind] || (E.table[cand.kind] = {}), m = k._meta || (k._meta = {});
    if (!m.firstSeen) m.firstSeen = new Date().toISOString();
    if (cand.autoName || cand.name) m.autoName = cand.autoName || cand.name;
    if (cand.type) m.type = cand.type;
    if (cand.sub && (!m.sub || m.sub.length < cand.sub.length)) m.sub = cand.sub;
    if (count === false) m.listed = true; else m.hits = (m.hits || 0) + 1;
  };
  /** 某类的拾取显示名：拾取系统里改过的名字优先，否则候选自带的名字 */
  E.nameOf = function (cand) { var p = E.get(cand && cand.kind, 'pick'); return (p && p.name) ? p.name : (cand ? cand.name : ''); };
  /** 对象表（给资源台页面）：每类一行 */
  E.list = function () {
    var out = [];
    for (var kind in E.table) { if (!has(E.table, kind)) continue; out.push({ kind: kind, meta: E.table[kind]._meta || {}, links: E.view(kind) }); }
    return out;
  };
  /* ── 辅助系统登记处（每个系统一小段，互相独立；要加系统就在这里再加一行）── */
  E.use('pick', { label: '拾取', fields: { name: { label: '拾取名字', type: 'text' }, off: { label: '不可拾取', type: 'bool' } } });
  E.use('res', { label: '资源台', fields: { object: { label: '资源对象', type: 'text' }, card: { label: '取自素材卡', type: 'text' } } });
})();
`;
