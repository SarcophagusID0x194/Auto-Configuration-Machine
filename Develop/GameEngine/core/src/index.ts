// 骨架的唯一出口。模块和游戏只从这里拿东西。
// 写法上的两条约定（为了以后整合台好把骨架原样内联进单文件）：
//   1. 只有具名的导入和导出，没有默认导出；
//   2. 类型只用 import type 拿（擦除类型后不留一行）。
export { createWorld } from './world.ts';
export { CORE_VERSION, fitsCore } from './version.ts';
export { canonical, isJson, toJson } from './json.ts';
export { createRng, hashString } from './rng.ts';
export { errData } from './log.ts';
export { GETTERS, MAX_DEPTH, OPS, PLACE_ACTIONS } from './expr.ts';
export { hitTest, pickIn, screenToWorld, sortByLayer, worldToScreen } from './render.ts';
export { createGrid, overlap, segmentHit, shapeOf } from './collision.ts';
export type { Grid, Shape } from './collision.ts';
export { checkCfgRefs, validateConfig, validateRules } from './validate.ts';
export type { ActionFn, Actions, Backend, Bus, Camera, Clock, Ctx, Data, DrawItem, DrawKind, Entities, EntityId, EventSpec, Expr, FieldType, Flow, FlowDef, FlowState, GameEvent, Handler, InputRecord, InputRecordWithStep, Issue, Json, Level, Log, LogEntry, Module, Place, Rng, Rule, Rules, Services, Timers, UpdateFn, ViewFn, World, WorldOptions } from './types.ts';
