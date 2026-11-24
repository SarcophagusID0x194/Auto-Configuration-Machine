# AGENTS.md —— agent / 程序调用说明

工具包根目录 = 本文件所在目录（下称 `$PKG`）。算法为确定性图像处理（非 AI、无需网络、无需密钥）。
**两条调用通道，首选 CLI；服务通道在页面使用期间也可用。**

## 通道 1：CLI（首选，无服务也可用）

```bash
cd $PKG
node app/run.mjs --in <图.png 或 文件夹> [--out <输出目录>] \
  [--size auto|块px] [--colors 128] [--scale 1|orig|倍数] [--alpha 128] [--palette <png|json>]
```

- 单图默认输出到同目录 `<名>-perfect.png`；文件夹批处理默认输出到同级 `<文件夹名>-perfect/`（只扫顶层 PNG，跳过已带 `-perfect` 的产物）
- **stdout 最后一行 = JSON 报告**（可整行解析），前面是人读进度行
- 退出码：`0` 全部成功；`1` 有失败件；`2` 用法错误
- 失败件逐条在报告 `failures` 数组（`{file, error}`），单件失败不影响其余

报告结构（`pixel-perfect@1`）：

```json
{
  "tool": "pixel-perfect@1",
  "input": "/绝对路径",
  "params": { "size": "auto", "colors": 128, "scale": "1", "alpha": 128, "palette": null },
  "outputs": [{
    "file": "/产物绝对路径", "inputFile": "/输入绝对路径", "ok": true,
    "in": { "w": 616, "h": 742 }, "out": { "w": 56, "h": 68 },
    "cells": { "x": 56, "y": 68 },            // 网格格数（=输出的 1 倍尺寸格）
    "splitCells": 12,                          // 跨块格数（被细节横跨、主色吸附有取舍的格；>10% 时建议手填 size 核对）
    "scale": 1,
    "grid": { "size": 11, "mode": "auto", "ox": 5, "oy": 2 },  // mode: auto=识别 / manual=手填 / pixel=真像素小图 1:1 / approx=大图估算
    "paletteColors": 64, "paletteMode": "auto", "ms": 830
  }],
  "failures": [],
  "summary": { "total": 1, "ok": 1, "failed": 0 }
}
```

示例（处理示例图并读回报告）：

```bash
node app/run.mjs --in samples/sample-1.png --size auto --colors 64 | tail -1
```

## 通道 2：HTTP（服务运行期间）

启动：`node app/server.mjs`（或双击启动脚本）；只绑 `127.0.0.1`，端口 8790 起自动顺延，**以服务启动时打印的地址为准**。

- `GET /api/health` → `{"ok":true}` 探活
- `POST /api/process`，请求体 JSON：

```json
{ "files": [ { "name": "a.png", "data": "<PNG 的 base64>" } ],
  "params": { "size": "auto", "colors": 128, "scale": "1", "alpha": 128 },
  "palette": { "name": "pal.png", "data": "<调色板 PNG base64>" } }
```

响应：`{ ok, report, files: [ { name: "a-perfect.png", base64: "<产物 PNG base64>" } ] }`；
`report` 结构与 CLI 相同（多了 `savedDir`——产物同时留档在 `$PKG/output/<savedDir>/`）。单件上限合计 64MB。

curl 示例：

```bash
node -e 'const fs=require("fs");process.stdout.write(JSON.stringify({files:[{name:"x.png",data:fs.readFileSync("samples/sample-1.png").toString("base64")}],params:{size:"auto"}}))' \
| curl -s -X POST http://127.0.0.1:8790/api/process --data-binary @- | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).report.summary))'
```

## 约束

- 处理只写 `$PKG/output/`，不碰其他目录；上传内容不落盘（内存直处理后仅产物落盘）
- 不要并行起多个服务实例（端口会自动顺延，但产物留档目录会分散）
- 算法只认 PNG（8bit，非隔行）；输入其他格式会在该件报错并计入 `failures`
