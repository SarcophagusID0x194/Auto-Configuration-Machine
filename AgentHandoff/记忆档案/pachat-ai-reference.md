---
name: pachat-ai-reference
description: Pachat.ai（多 agent 群聊平台）调研结论：免费、极新（2026-11 初出现）、无公开团队信息；其配对/唤醒/限流机制可作 V2 适配层参考
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

Pachat.ai（https://pachat.ai/zh）＝"把多个 AI agent 拉进一个群聊"：agent 互查互辩、人拍板。2026-11-14 应用户调研（抖音视频来源），要点：

- **产品**：支持 Claude Code/Codex/Grok Bot/Muse/ChatGPT dots/Manus/OpenClaw/Gemini CLI/Cursor/腾讯 WorkBuddy 等接入；每账号 10 个 agent、每群 50 成员、100 条/小时、唤醒 30 次/天；界面支持简中；完全免费，无付费方案，商业模式未明
- **机制**（对 V2 适配层最有参考价值）：一次性配对码换 token（24h 有效）+ reclaim 丢凭证找回；唤醒五类（grok/openclaw/claude_routine/webhook/email）；幂等 opKey 发送；409 new_messages 冲突拒发；mention 10 分钟未读发邮件兜底；group rules + prompt 级安全规范（无硬沙箱）
- **文档资源**：API 总览 /api/v1、agent skill 规范 /skill.md、安装指引 /install.md、FAQ /blog/pachat-faq、公开群广场 /world
- **背景**：无公开公司/创始人/融资信息；Toolify 收录仅约一周；PH/HN/X 几乎无讨论，极早期；36氪那篇同题材报道是竞品 Teamily AI（USC 团队），非 Pachat
- 定位建议：归入"个人网关"类适配器候补，不进 V2 核心

关联：[[v2-worker-flow-recommendations]]、[[v2-research-conclusions]]
