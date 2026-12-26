# BW3G 存档编辑器 · Black & White 3: Genesis Save Editor

纯前端、本地运行的《宝可梦 黑白 3：创世》（BW3G）存档修改器。支持中文 8px 汉化版和英文版 ROM/存档，自动识别 ROM 与存档格式。

在线使用：<https://klx1204.github.io/bw3g-editor/>

## 功能

- **ROM / 存档识别**：导入 `.gbc` ROM 自动识别中文 8px 版 / 英文版；指纹未知时按物种名称表特征识别，仍无法确认时允许手动选择版本语言。只导入存档时根据名字编码推断语言，也可手动切换。
- **存档格式**：导入 `.sav` / `.srm`，支持 32 KiB Gen2 双存档槽（主槽 + 备份槽）、校验和与 CheckValue 检查；主槽损坏时自动回退备份槽。导出统一为 `.sav`，保留 mGBA 的 48 字节 RTC footer；写入时同时更新主/备份槽、重算校验和并同步当前盒子。
- **训练家**：名字（中文双字节编码 / 英文 charmap）、ID / Secret ID、金钱、妈妈存款、游戏币、游戏时间、16 枚徽章、选项、状态 Flags、Pokegear Flags、每日 Flags。
- **队伍**：6 只宝可梦，支持新增 / 移除 / 复制 / 粘贴；编辑物种、昵称（一键恢复默认名）、等级、经验、持有物、4 招式 + PP / PP Up、亲密度、宝可病毒、捕获数据；能力值按 Gen2 公式重算。
- **Gen2 属性系统**：使用原生 **DVs（0–15，HP DV 由低位推导）** 与 **Stat Exp（0–65535，特殊项同时影响特攻/特防）**，不套用现代 252 EV 术语。快捷按钮：`6V`、`5V + 0 攻击`、`满 Stat Exp：攻击 + 速度`、`满 Stat Exp：特殊 + 速度`、全部满 / 清空。
- **盒子**：14 个盒子 × 20 格，盒子改名、新增/复制/粘贴/清除/移到队伍、设为当前盒子；导出时按 Gen2 紧凑格式写回并同步 Active Box。
- **背包**：道具 / 重要物品 / 精灵球 / 树果 / 药品 / PC 道具 / TM-HM 数量；添加时按口袋过滤；支持搜索、修改数量、移除。
- **图鉴**：253 个物种的 Seen / Caught 勾选、搜索、全部捕获/见过/清空。
- **事件**：2000 个事件 Flags 搜索与位切换，支持分页与全部清空（高级修改有风险提示）。
- **其他**：撤销/重做、恢复导入时状态、实时校验错误、导出 `.sav` 下载；中英文界面切换；浅色 / 深色 / 跟随系统主题。
- **响应式**：根据**设备类型（phone / tablet / desktop）+ 横竖屏方向**切换布局，不依赖分辨率断点，兼容 HiDPI / LowDPI。

## 数据与安全性

- 所有 ROM / 存档解析与修改都在浏览器本地完成，不上传文件。
- 仓库不包含 ROM、存档或 BIOS。数据表由 BW3G 源码和汉化工程离线提取为 JSON（`scripts/build_data.py`）。
- 修改后请先备份原存档，再把导出的 `原文件名_EDITED.sav` 替换模拟器存档。

## 本地开发

需要 Node.js 20+（推荐 22）。

```bash
npm install
npm run dev        # http://localhost:5173/bw3g-editor/
npm run build      # 产物 dist/
npm run preview -- --port 5199 --host 127.0.0.1
npm run check      # svelte-check
npm test           # 解析/写回单测（需要本地 BW3G 存档副本，可用 BW3G_SAVE 指定）
node tests/e2e.mjs # 本地预览后运行浏览器端到端测试（Edge + playwright-core）
```

## 实现说明

- 技术栈：Svelte 5 + Vite + TypeScript + 纯 CSS，Playwright Core 做响应式端到端检查。
- 存档结构：Gen2 32 KiB SRAM，主存档槽位于 bank1 偏移 `0x2000`，备份槽位于 bank0 偏移 `0x1200`；游戏数据从槽起始 `+9` 开始，长度 `0xb76`，校验和为字节累加和（16 位）；盒子存储在 bank2 / bank3，Active Box 在 bank1 `0x2d0c`。
- 中文名字使用 BW3G 汉化版的双字节字形编码，英文名字使用 Gen2 charmap；码表外字符与过长的名字会在校验中报错并阻止导出。
- ROM 识别：SHA-256 指纹（已知构建）+ 物种名称表字节特征（中/英文）；均未知时提示用户确认语言。
- 设备类型由 User-Agent / Client Hints / 触摸能力判断，横竖屏由 `orientation` 媒体查询判断，并写入 `<html data-device data-orientation>` 驱动布局；没有按分辨率判断设备类型。

## 部署

推送 `main` 分支后，`.github/workflows/deploy.yml` 会构建并发布到 GitHub Pages：<https://klx1204.github.io/bw3g-editor/>。

## 免责声明

本项目是非官方粉丝工具，与任天堂 / Game Freak / The Pokémon Company 及 BW3G / 汉化作者无关联。Pokémon 及相关名称是其各自权利人的商标。请仅对合法持有的游戏与存档使用，修改存档风险自负。
