# Develop/Skill · 项目维护级技能池

> 2026-11-23 约定（技能随域走第三家）：**维护项目本身**的技能放这里——升级管家、平台体检、库治理这类
> 「项目当系统来养」的运行手册。资源域技能在 `Develop/Resource/Skills/`，App 开发技能在 `Develop/App/Skills/`。

## 约定

1. 每技能一目录：`SKILL.md`（必，开放规范 frontmatter）+ `skill.yaml`（档案）+ `scripts/`（如有，零依赖）。
2. 新增技能：口语触发仍在 `Develop/Resource/Skills/口语指令.md` 补一行（用户唯一入口），底层列指回本目录。
3. 脚本内引用 OS/Platform 等项目模块：相对路径上跳 4 级=项目根（scripts/ → 技能目录 → Skill → Develop → 根）。

## 技能清单

| id | 干什么 |
|---|---|
| `butler-upgrade` | 管家（OpenMausBot）升级全链 SOP：前置检查→拉源（通道分流/两段式）→源码树暂存回放→清孤儿重启→契约冒烟（smoke.mjs）→六处归档 |
