// 任务与对话：数据驱动。任务是一串阶段，每阶段听事件、满足条件就进下一阶段；对话是一棵树，玩家选一个分支。
import type { Data, Module, World } from '../../../../core/src/index.ts';

export interface QuestDef {
  id: string;
  stages: { id: string; on: string; need?: number; done?: string; say?: string }[];
}
export interface DialogueDef {
  id: string;
  lines: { text: string; choices?: { text: string; next?: string; event?: string }[] }[];
}
export interface QuestModule extends Module {
  registerQuest(def: QuestDef): void;
  registerDialogue(def: DialogueDef): void;
  start(world: World, id: string): void;
  say(world: World, id: string): string | undefined;
  choose(world: World, id: string, index: number): boolean;
  progress(world: World, id: string): Data | undefined;
}
export function createQuest(): QuestModule {
  const quests = new Map<string, QuestDef>();
  const dialogs = new Map<string, DialogueDef>();
  const module: QuestModule = {
    name: 'quest',
    version: '0.1.0',
    core: '0.5',
    events: { emits: ['quest_done', 'dialogue_choice'] },
    registerQuest: (def) => void quests.set(def.id, def),
    registerDialogue: (def) => void dialogs.set(def.id, def),
    start: (world, id) => {
      if (!quests.has(id) && !dialogs.has(id)) {
        world.log.error('任务', `没有「${id}」这个任务或对话`);
        return;
      }
      world.vars['quest:' + id] = { stage: 0, count: 0, line: 0 };
    },
    say: (world, id) => {
      const d = dialogs.get(id);
      const p = world.vars['quest:' + id] as Data | undefined;
      if (d === undefined || p === undefined) return undefined;
      return d.lines[Number(p.line) ]?.text;
    },
    choose: (world, id, index) => {
      const d = dialogs.get(id);
      const p = world.vars['quest:' + id] as Data | undefined;
      if (d === undefined || p === undefined) return false;
      const line = d.lines[Number(p.line)];
      const choice = line?.choices?.[index];
      if (choice === undefined) return false;
      if (choice.event !== undefined) world.events.emit(choice.event, { quest: id, choice: index });
      world.events.emit('dialogue_choice', { quest: id, choice: index });
      if (choice.next !== undefined) {
        const i = d.lines.findIndex((l) => l.text === choice.next);
        p.line = i >= 0 ? i : Number(p.line) + 1;
      } else p.line = Number(p.line) + 1;
      world.vars['quest:' + id] = p;
      return true;
    },
    progress: (world, id) => world.vars['quest:' + id] as Data | undefined,
    setup: (world) => {
      world.events.define('quest_done', { fields: ['id'] });
      world.events.define('dialogue_choice', { fields: ['quest', 'choice'] });
      // 每个事件只订阅一次：来了事件，逐个任务看「当前阶段」是不是听这个事件。只推进当前阶段，不推进后面的
      const listened = new Set<string>();
      for (const q of quests.values()) for (const stage of q.stages) listened.add(stage.on);
      for (const name of listened) {
        if (!world.events.defined(name)) continue;
        world.on(name, () => {
          for (const q of quests.values()) {
            const p = world.vars['quest:' + q.id] as Data | undefined;
            if (p === undefined) continue;
            const stage = q.stages[Number(p.stage)];
            if (stage === undefined || stage.on !== name) continue; // 当前阶段不听这个事件
            p.count = Number(p.count) + 1;
            if (Number(p.count) >= (stage.need ?? 1)) {
              p.stage = Number(p.stage) + 1;
              p.count = 0;
              if (Number(p.stage) >= q.stages.length) world.events.emit('quest_done', { id: q.id });
              world.vars['quest:' + q.id] = p;
            }
          }
        });
      }
    },
  };
  return module;
}
