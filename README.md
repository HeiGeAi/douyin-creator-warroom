<div align="center">
  <img src="assets/cover.png" alt="douyin-creator-warroom · 抖音创作者三维作战室完整界面" width="100%">
</div>

# douyin-creator-warroom

<div align="center">

![Version](https://img.shields.io/badge/version-1.5.0-07C160.svg)
[![豆包工作在线成品](https://img.shields.io/badge/DoubaoWork-在线成品体验-07C160.svg)](https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-免登录镜像-2563EB.svg)](https://heigeai.github.io/douyin-creator-warroom/)
![Three.js](https://img.shields.io/badge/3D-Three.js%20r149-0e7490.svg)
![Zero Backend](https://img.shields.io/badge/backend-none%20%7C%20100%25%20local-1f2937.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

**抖音创作者三维作战室 · 一个作品挂多条平台发布记录的 3D 数据复盘台 | Multi-platform 3D Creator Analytics War Room**

v1.5 P0 把“一条视频一行”升级为“作品层 + 平台发布记录层”。同一个作品可以挂抖音、小红书、视频号、B站、快手 1 到 5 条发布记录；播放按平台并列，不跨平台求和，不混用比率口径。

把密密麻麻的后台纯文字报表，变成会旋转的 3D 玻璃幕墙摩天楼、流水转化漏斗与太阳系爆款象限；新增作品详情、平台贡献环、发布日历与单条体检卡，纯本地浏览器运行，零后端、零数据外传。

**[豆包工作官方成品链接](https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk)** • **[GitHub Pages 免登录体验](https://heigeai.github.io/douyin-creator-warroom/)** • [完整界面与动态预览](#完整界面与动态预览-screenshots--live-previews) • [一键复刻](#丢给你的豆包工作一键复刻-one-click-clone) • [本地运行与 CSV 导入](#本地使用与-csv-补录-local--csv) • [English](#english)

</div>

> **在线成品直达**：
> - 豆包工作官方成品链接：[https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk](https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk)
> - GitHub Pages 免登录在线体验：[https://heigeai.github.io/douyin-creator-warroom/](https://heigeai.github.io/douyin-creator-warroom/)

---

## 完整界面与动态预览 Screenshots & Live Previews

### 1. 全屏界面总览（顶部封面为视图 A：作品能量柱矩阵）

| 视图 B：三维流水转化漏斗（完整界面） | 视图 C：太阳系爆款象限分布（完整界面） |
|---|---|
| <img src="assets/previews/screen-view-b-funnel.png" alt="视图 B 三维流水转化漏斗完整界面" width="100%"> | <img src="assets/previews/screen-view-c-cosmos.png" alt="视图 C 太阳系爆款象限分布完整界面" width="100%"> |
| 曝光 → 2 秒留存 → 5 秒留存 → 完整完播 → 深度互动 → 精准涨粉六层收窄，红标最大断层 | 5 秒完播 × 互动率三维深空坐标，带环土星标爆款、蓝绿地球标高完播、红火星标低留存预警 |

| 一键导出 Markdown 复盘简报 | 本地 CSV 补录弹窗（零上传纯本地计算） |
|---|---|
| <img src="assets/previews/screen-brief-modal.png" alt="一键复盘简报弹窗界面" width="100%"> | <img src="assets/previews/screen-csv-modal.png" alt="本地 CSV 补录导入弹窗界面" width="100%"> |
| 自动输出周期数据总览、Top3 标杆拆解与下期选题钩子，支持一键复制或下载 `.md` | 拖拽或选择本地 CSV 即刻重算全部 3D 视图与雷达指标，所有数据仅在浏览器内存处理 |

### 2. 实机 3D 交互动态演示（GIF）

<div align="center">
  <img src="assets/previews/demo-3views.gif" alt="三视图丝滑切换动态演示" width="84%">
</div>

| 视图 A：摩天楼拖拽与雷达联动 | 视图 B：六层三维流水转化漏斗 | 视图 C：太阳系爆款象限交互 | 复盘简报与 CSV 补录实录 |
|---|---|---|---|
| <img src="assets/previews/view-a-skyscrapers.gif" alt="视图 A 摩天楼沙盘与雷达联动" width="100%"> | <img src="assets/previews/view-b-funnel.gif" alt="视图 B 三维流水漏斗" width="100%"> | <img src="assets/previews/view-c-cosmos.gif" alt="视图 C 太阳系宇宙象限" width="100%"> | <img src="assets/previews/workflow-brief-csv.gif" alt="复盘简报与 CSV 补录交互演示" width="100%"> |

---

## 这是什么 What is this

一个为短视频自媒体创作者打造的纯本地单页 3D 数据复盘终端，由 **豆包工作（DoubaoWork）** 历经 22 轮视觉与交互打磨完成：

- ✅ **零后端、纯本地计算**：原生 HTML / CSS / JS + Three.js，断网双击单文件 `抖音创作者作战室-演示版.html` 就能打开，CSV 数据全在本地浏览器内存里计算，绝不上传任何服务器。
- ✅ **多平台作品层**：120 个作品、300 条平台发布记录、897 条快照，覆盖抖音 / 小红书 / 视频号 / B站 / 快手；一个作品最多挂 4 个平台。
- ✅ **不混算口径**：顶部播放按平台分行并列，不出现跨平台播放总和；比率类指标在跨平台对比时标灰，并提示“口径不同，不可直接比较”。
- ✅ **平台贡献环**：单作品可切换播放、完播、涨粉三个口径，五个平台各占一段，缺数据平台用灰色虚线段。
- ✅ **发布日历与同步冲突**：月视图显示作品缩略、平台小圆点、撞车黄边 / 红边和断更灰底；24 小时内多平台发布只提示，不改排期、不自动发布。
- ✅ **单条体检卡**：2 秒留住、5 秒完播、完播、互动率、涨粉率五段指标，对标同平台同类型近 30 条历史分位，红黄绿灰只由规则计算。
- ✅ **归并与拆分**：根据标题、封面、时长和发布时间计算相似度。通过初筛的作品对达到 0.60 列为候选，达到 0.85 只标记为高相似候选。所有候选都需人工确认，不会自动合并。审计记录保存在 localStorage。
- ✅ **右侧 AI 数据参谋 + 一键复盘简报**：单条作品五维雷达打分、优点与卡点自动归因，支持一键生成并下载 Markdown 复盘简报。
- ✅ **面向豆包工作一键复刻**：把本仓库交给你的豆包工作，利用豆包工作与抖音同源生态的内置浏览器能力，安全读取你自己已登录的抖音创作者后台数据，搭建个人专属的每日自动复盘台。

> **脱敏说明**：仓库内置的 `data/douyin.json` 与在线演示页内所有账号信息、120 个作品标题、300 条发布记录及指标均为**合成演示数据**，账号、ID、标题、链接都明显标注“演示”，不含任何真实账号信息或隐私字段。

## 为什么不一样 Why it's different

| 维度 | 传统创作者后台 / 普通表格 | 本项目（抖音创作者三维作战室） |
|---|---|---|
| **一眼找问题** | 几百行纯数字来回翻页，看不出全局结构 | 3D 摩天楼高度 + 翡翠绿/红帽颜色，1 秒锁定爆款与低留存雷区 |
| **数据获取方式** | 手动逐页复制，或冒风险折腾第三方外挂脚本 | 交给豆包工作在内置浏览器安全读取本人已登录后台，或直接导入官方 CSV |
| **复盘频率** | 做一次累半天，很难坚持每周看 | 一键刷新本地快照 + 自动生成 Markdown 简报与下期选题建议 |
| **视觉与隐私** | 常见 AI 黑底霓虹模板刺眼；云端工具要传数据 | 清透瑞士冷白底盘 + 单一翡翠绿（`#07C160`），100% 本地运行零上传 |

---

## 丢给你的豆包工作一键复刻 One-Click Clone

把下面这段提示词直接发给你电脑里的 **豆包工作（DoubaoWork）**，它会自动克隆本仓库、连上你本人已登录的抖音创作者中心，帮你生成专属个人版并开启日常复盘（完整多套提示词见 [`prompts/doubao-work-oneclick-clone.md`](prompts/doubao-work-oneclick-clone.md)）：

```text
请帮我基于开源仓库 HeiGeAi/douyin-creator-warroom 复刻一套属于我自己的抖音创作者三维作战室：

1. 把这个仓库克隆到本地项目目录，保留清透冷白底盘 + 单一翡翠绿（#07C160）视觉风格和 A / B / C 三个 3D 交互视图。
2. 在内置浏览器里打开我已登录的抖音创作者中心“数据中心 / 投稿列表”，低频安全读取我本人名下的作品数据（如未登录先暂停等我扫码；严禁高频请求，绝不抓取他人账号）。
3. 按 data/douyin.json 的 v1.5 结构生成我自己的本地 data/douyin.json 与 data/app-data.js：保留 works、videos、snapshots、metricDict 四层，缺失指标保留 null，不伪造 0，不把不同平台播放相加。
4. 运行 python3 tools/pack_public.py 打包出我的个人单文件版本，并按 960px 到 1920px 窗口实测无报错后交付给我。
5. 含我真实数据的文件只保留在本地，不要上传到任何公开仓库。
```

### 每天 / 每周安全复盘建议

- 只在本人已登录的创作者后台低频读取自己的近期增量数据（建议每日 1 次或每周 1 次），稳定安全、不触发异常风控。
- 每次同步后直接点页面右上角 **“复盘简报”**，一键导出当期 Markdown 复盘与选题建议。

---

## 本地使用与 CSV 补录 Local & CSV

### 方式 1：直接在线体验

- **豆包工作官方成品链接**：[https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk](https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk)
- **GitHub Pages 免登录在线镜像**：[https://heigeai.github.io/douyin-creator-warroom/](https://heigeai.github.io/douyin-creator-warroom/)

### 方式 2：双击单文件离线运行

克隆仓库后直接打开单文件 `抖音创作者作战室-演示版.html`（全部样式、Three.js 与演示数据均已内联，约 1.3 MB）：

```bash
git clone https://github.com/HeiGeAi/douyin-creator-warroom.git
cd douyin-creator-warroom
open 抖音创作者作战室-演示版.html
```

或者起本地静态服务开发调试：

```bash
python3 -m http.server 8787 --bind 127.0.0.1
# 浏览器打开 http://127.0.0.1:8787/index.html
```

### 方式 3：导入自己的 CSV 表格（零代码）

点击页面顶部 **“CSV 补录”** 按钮，上传按下方表头整理好的 CSV 文件（仓库自带可直接测试的样例 [`examples/sample-import.csv`](examples/sample-import.csv)）：

```text
title,date,view,c2,c5,comp,avg,like,cmt,fav,shr,sub,home,dur
```

- `title`、`date`、`view` 必填。支持逗号、分号或制表符分隔。标题里含分隔符或换行时请用双引号包住，内部双引号写两次，例如 `"B,C 和 ""AI"""`。
- `date` 支持 `2026-11-26`、日期时间和 10 位秒或 13 位毫秒时间戳。未写时区的日期按北京时间解析。
- `c2`、`c5`、`comp` 支持 `0.31` 或 `31%`。`0.5%` 表示 `0.005`，无百分号时 0 到 1 是比例，大于 1 到 100 是百分数。
- `dur` 的数字单位是毫秒，也支持 `分:秒` 和 `时:分:秒`。`1:52` 等于 `112000` 毫秒，`avg` 仍用秒。
- 选文件后可以在文本框编辑全文。提交只读取当前文本，任何一行无效都会提示行号，整表不写入。
- 旧 CSV 没有 `work_id`、`platform`、`post_id` 时，自动生成一个新作品，平台默认 `douyin`，发布记录编号递增；缺失指标记为空值，不写 0，不报错
- 可选列 `platform` 取 `douyin`、`xhs`、`channels`、`bilibili`、`kuaishou`、`other`；同一作品多平台请合并到同一份 JSON 的 `works / videos / snapshots`，CSV 只做快速补录

修改源码或更新 `data/app-data.js` 后，运行一行命令重新生成离线单文件：

```bash
python3 tools/pack_public.py
python3 tools/validate_repo.py
```

运行 `node --test tests/*.test.cjs` 检查 CSV 解析、平台覆盖与同步冲突。本机已有 playwright-core 和 Chromium 时，设置 `CHROME_PATH` 后运行 `node --test tests/*-browser.cjs`，检查网页和离线单文件的 CSV 导入与人工归并。

---

## 目录结构 Structure

```text
douyin-creator-warroom/
├── index.html                            # 多文件开发入口 & GitHub Pages 首页
├── 抖音创作者作战室-演示版.html            # 自包含离线单文件（约 1.3 MB，双击直开）
├── assets/
│   ├── styles.css                        # 冷白雾灰底盘 + 翡翠绿单一主色视觉系统
│   ├── app-core.js                       # 作品层、发布记录、快照、口径字典、归并、体检与简报
│   ├── app-charts.js                     # 纯 SVG 趋势折线、五维雷达与基因双柱图
│   ├── app-stage.js                      # Three.js 三视图（按作品 / 按平台着色）
│   ├── csv-import.js                     # CSV 解析、校验与文件读取
│   ├── app-ui.js                         # 总览、作品详情、贡献环、日历、体检卡、归并、CSV 与简报
│   ├── cover.png                         # 2000×1065 完整全景主示意图（视图 A）
│   ├── img/advisor.svg                   # 抽象数据参谋标识
│   └── previews/                         # 视图 B/C/简报/CSV 全屏截图与 5 段交互 GIF 预览素材
├── data/
│   ├── douyin.json                       # v1.5 脱敏合成数据：120 works / 300 posts / 897 snapshots
│   └── app-data.js                       # 内联数据脚本（供 file:// 离线直开）
├── docs/
│   ├── schema-v1.5-p0.md                  # 作品 / 发布记录 / 快照 / 口径字典结构说明
│   └── p0-screenshots/                    # v1.5 P0 验收截图（场景 + 宽度命名）
├── examples/
│   └── sample-import.csv                 # 旧版扁平 CSV 样例，验证自动补作品
├── prompts/
│   └── doubao-work-oneclick-clone.md     # 豆包工作一键复刻、每日复盘与换肤提示词库
├── tools/
│   ├── generate_demo_data.py             # 零依赖、可重复运行的多平台合成数据生成器
│   ├── pack_public.py                    # 自包含单文件 HTML 打包脚本（零外部依赖）
│   └── validate_repo.py                  # v1.5 schema、数据规模、口径与离线单文件校验
└── vendor/
    └── three.min.js                      # Three.js r149 UMD
```

---

## v1.5 P0 验收截图 Acceptance Screenshots

所有截图由 headless Chrome 158 + SwiftShader 实际渲染，保存在 [`docs/p0-screenshots/`](docs/p0-screenshots/)，文件名包含场景与宽度：

| 场景 | 截图 |
|---|---|
| 总览按作品（1440） | [`overview-work-1440.png`](docs/p0-screenshots/overview-work-1440.png) |
| 总览按平台（1440） | [`overview-platform-1440.png`](docs/p0-screenshots/overview-platform-1440.png) |
| 作品详情与平台贡献环（1440） | [`work-detail-1440.png`](docs/p0-screenshots/work-detail-1440.png) |
| 发布日历（1440） | [`calendar-1440.png`](docs/p0-screenshots/calendar-1440.png) |
| 日历当天记录与冲突提示（1440） | [`calendar-day-panel-1440.png`](docs/p0-screenshots/calendar-day-panel-1440.png) |
| 单条体检卡五段分位（1440） | [`checkup-1440.png`](docs/p0-screenshots/checkup-1440.png) |
| 缺 T7d 待补（1440） | [`missing-t7d-1440.png`](docs/p0-screenshots/missing-t7d-1440.png) |
| 已删除记录（1440） | [`deleted-post-1440.png`](docs/p0-screenshots/deleted-post-1440.png) |
| 归并确认弹窗（1440） | [`merge-confirm-1440.png`](docs/p0-screenshots/merge-confirm-1440.png) |
| 合并后审计记录（1440） | [`merge-applied-1440.png`](docs/p0-screenshots/merge-applied-1440.png) |
| 视图 B 漏斗（1440） | [`view-b-1440.png`](docs/p0-screenshots/view-b-1440.png) |
| 视图 C 象限（1440） | [`view-c-1440.png`](docs/p0-screenshots/view-c-1440.png) |
| CSV 补录后（1440） | [`csv-import-1440.png`](docs/p0-screenshots/csv-import-1440.png) |
| 复盘简报（1440） | [`briefing-1440.png`](docs/p0-screenshots/briefing-1440.png) |
| 账号策略与选题（1440） | [`strategy-1440.png`](docs/p0-screenshots/strategy-1440.png) |
| 纯净模式（1440） | [`pure-mode-1440.png`](docs/p0-screenshots/pure-mode-1440.png) |
| 离线单文件（1440） | [`offline-single-1440.png`](docs/p0-screenshots/offline-single-1440.png) |
| 响应式 960 / 1180 / 1440 / 1920 | [`overview-960.png`](docs/p0-screenshots/overview-960.png) / [`overview-1180.png`](docs/p0-screenshots/overview-1180.png) / [`overview-1440.png`](docs/p0-screenshots/overview-1440.png) / [`overview-1920.png`](docs/p0-screenshots/overview-1920.png) |

### 复现验收命令

```bash
python3 tools/generate_demo_data.py       # 可重复生成多平台演示数据
python3 tools/pack_public.py              # 生成自包含单文件
python3 tools/validate_repo.py            # schema / 规模 / 口径 / 离线单文件校验
```

性能实测（CDP 真实时钟，500 条发布记录 / 3097 条快照）：`T.rebuild()` 25 ms，`currentList` 筛选平均小于 0.1 ms，视图维度切换 44 ms。超过 360 条塔体时 3D 舞台自动切为共享几何的简化塔体，保证 500 条规模下仍低于 100 ms；正常 120 作品 / 300 条演示规模保持完整七构件塔体。

已知取舍：旧字段 `c2` 沿用“2 秒跳出率”语义，体检卡按 `1 - c2` 计算「2 秒留住」；跨平台比率一律不直接比较，只做平台内历史分位。

---

## English

**Douyin Creator War Room** is a zero-backend, local-first multi-platform 3D analytics dashboard for short-video creators, iteratively refined with DoubaoWork.

### Highlights

- **Three Interactive 3D Views (Three.js)**: 7-part architectural skyscraper matrix (height = views, color = completion health), 6-tier flowing conversion funnel highlighting the steepest drop-off, and a cosmic quadrant scatter plot (Saturn = top views, Earth = high completion, Mars = low retention).
- **100% Local & Privacy-Safe**: Ships with synthetic demo data (`120` works / `300` platform posts / `897` snapshots). Import your own CSV locally in the browser with zero server uploads, or hand this repo to your own DoubaoWork client to sync your logged-in creator dashboard gently and generate daily Markdown reviews.
- **Instant Try**: Open the live DoubaoWork hosted app at [https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk](https://xcqpxcghoc.doubao.link/app/app_17jve3btpnk), visit the no-login GitHub Pages demo at [https://heigeai.github.io/douyin-creator-warroom/](https://heigeai.github.io/douyin-creator-warroom/), or open `抖音创作者作战室-演示版.html` directly offline. It never calls a platform API or external CDN.

### Quick Start

```bash
git clone https://github.com/HeiGeAi/douyin-creator-warroom.git
cd douyin-creator-warroom
python3 -m http.server 8787 --bind 127.0.0.1
```

Open `http://127.0.0.1:8787/index.html`, click **CSV 补录**, and test with `examples/sample-import.csv`.

---

## 致谢 | Credits

由 [@HeiGeAi](https://github.com/HeiGeAi)（问问黑哥）使用豆包工作实测打造。本项目为个人开源演示作品，非抖音官方产品；“抖音”商标及名称归其各自权利人所有。

## 许可证 | License

MIT。随便用，随便改，随便分享。

MIT License. Use it, fork it, share it.
