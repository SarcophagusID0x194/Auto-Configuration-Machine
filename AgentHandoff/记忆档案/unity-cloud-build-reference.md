---
name: unity-cloud-build-reference
description: Unity 工程多平台出包的「零本地环境」调研结论（2026-11-25）：三条路线（game-ci 云构建/官方 Codex 插件+CLI/Build Automation）、skill 生态现状、团结引擎 vs 国际版选型矩阵（Mac 出安卓包/版本推荐）、雷达条目未记（厂长说先不要做）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_dd4dd7f4-ec3b-463d-95a4-1fbe31891142
---

厂长问「有没有把 Unity 项目打包成不同平台的 skill，不用我下载环境和平台」——2026-11-25 调研结论（只探讨未动手；**雷达条目厂长说「先不要做，先了解」未记**，他发话再记）：

- **物理现实**：打包必须有 Unity 引擎本体在某台机器跑，skill 变不出引擎；本地零安装只有云端构建一条路。
- **skill 生态现状**：现成 Unity skill 全是「驱动已装好的本地 Unity」——①Unity 官方 Codex 插件（2026-09 官方出品，Companion License，**31 个官方 skill 九大类**：UI/2D/渲染/音频/AI Navigation/IAP/多人/WebGL 优化等；核心 `unity-cli` skill 能**自动安装 Editor、建项目、管包、构建、测试、读日志**；要求 Unity 6+；有 Claude Code 兄弟插件）②社区 Grade A Unity skill（覆盖桌面/iOS/Android/WebGL 打包描述但同样要求本地 Unity）③SDK 集成类（GetStream stream-unity、Google AdMob agent skills）与打包无关。
- **三条路线**：
  1. **game-ci 云构建（最贴合诉求，本机真零安装）**：[game-ci/unity-builder](https://github.com/game-ci/unity-builder) GitHub Action——工程推 GitHub→云端 Docker 跑官方 Unity 镜像（版本从 ProjectVersion.txt 自动读，可显式指定）→secrets 激活授权→构建→产物自己加 `actions/upload-artifact` 挂出下载。**前置三样**：GitHub 仓库（公开免费/私有耗分钟数）、Unity 授权 secrets（个人版一次性激活=UNITY_LICENSE+EMAIL+PASSWORD；专业版填序列号；官方声明不存储密码）、Android 签名 Keystore 存 secrets。**平台矩阵**：Android(apk/aab)/WebGL/Windows/Linux=Linux 云机器直出；macOS 走 macOS runner；**iOS 例外=云端只出 Xcode 工程，最终 ipa 还需一步 Mac**（GitHub 免费账户也有 macOS runner 分钟数）。提速=Library 缓存官方称 50%+（key 建议 `Library-项目名-平台-hashFiles(...)`）+bee 增量缓存。**已知坑**：workflow `env:` 不穿容器须 `dockerEnv` 转；Unity 6.6+ 要 ≥1GiB 共享内存（dockerShmSize 1025m）；Unity 密码带特殊字符激活会出问题（建议纯字母数字）；多平台 matrix 时 targetPlatform 不决定 runner OS。
  2. **官方插件+CLI（第三条中间路）**：skill 自动装 Editor，零手动但引擎落本机；本地秒级迭代用它。
  3. **Unity Build Automation（官方云服务）**：后台连仓库推送即构建，零配置看定价。
- **对本项目**：云构建发生在**生产期**，不碰「运行时本地」红线（同取料线上 GitHub 的逻辑）。**打包环节的云 skill 现成生态没有**——需求触发时自封薄壳（workflow 模板+触发+产物回收，软链给角色，同 blender-skills 做法）。
- **复访条件**：真有 Unity 工程要出包 / 厂长把 Unity 定为第二编译靶时→记雷达+做薄壳 skill。
- 来源：game.ci/docs/github/builder · github.com/game-ci/unity-builder（含 releases）· github.com/marketplace/actions/unity-builder · unity.com/blog/unity-plugin-codex · developers.google.com/admob/unity/agent-skills · GetStream/agent-skills（2026-11-25 查证）

**团结引擎 vs 国际版选型（2026-11-25 晚续问，只了解未动手）**：
- **团结引擎**=Unity 中国定制（Unity 2022 LTS 基底，1.x 版本线）：**Build Settings 直出 MiniGame 目标（微信/抖音内置）**＝国内小游戏最短路径；Hub 加「MiniGame Build Support」模块；注意 **1.5.0 有缺「抖音小游戏」选项的用户反馈→装比 1.5 更新的版本**；团结专业版打包微信小游戏带水印（去水印走团结云 devops.unity.cn 选微信小游戏平台构建）。
- **国际版**：Mac 装「国际版 Unity Hub」（unity.com，与团结 Hub 是两个独立应用可并存）；**版本推荐 Unity 6.3 LTS（6000.3，2025-12 发布、支持到 2027-12）**——6000.0 LTS 支持已于 2026-10 结束别新装、6000.4+ 是短支持 Tech Stream、Unity 7 未出；Apple Silicon 原生；每编辑器占盘 ~8GB 起；国内直连 Unity CDN 慢。
- **兼容性矩阵（选引擎前必看）**：团结 ✗官方 AI 插件（锁 Unity 6+）✗game-ci 镜像（只有国际版）→**团结=本地构建为主**；国际版 ✗内置 MiniGame 目标（出国内小游戏靠微信官方转换工具链绕一道）。
- **Mac 出安卓包（两引擎通用）**：Hub → Installs → Add modules → 勾 Android Build Support（子项 OpenJDK+Android SDK & NDK Tools 自动下载配好，**不需要 Android Studio**）→ Preferences→External Tools 全勾「Installed with Unity」→ Build Settings→Android→Switch Platform→Build 出 apk/aab；调试包自动 debug keystore，正式包自建 release keystore。
- **推荐组合（已呈厂长）**：国内小游戏交付→团结最新版+MiniGame/Android 模块；要官方 AI 插件+云构建→国际版 6000.3；两个都要→并排装按单选引擎。
