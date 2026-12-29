<p align="center"><img src="docs/banner.jpg" alt="Fagio：一位自动帮手，三颗大脑，一个窗口"></p>

<p align="center"><b>把 Claude、GPT、Gemini 请进同一场茶会。</b><br>Windows 桌面应用 · 对话记录存在本机 · 自用的同人小项目</p>

> *「F·A·G·I·O —— Facilitatrice Automatisée Généraliste Interactive et Omnitâche。」*
>
> 翻译过来就是：**全功能通用型自动机关。**

<p align="center"><img src="docs/film.jpg" width="720" alt="介绍片：三家 AI，一个窗口"><br><sub>54 秒介绍片，桑多涅原声。即将在哔哩哔哩发布</sub></p>

## 这是什么

桌面上开着 Claude Code、Codex、Antigravity 三个窗口，问一句话要先想“该去哪边问”——太不优雅了。

Fagio 只有一个窗口。你坐下喝茶，想让谁回答就点谁；真正干活的，还是你电脑上那三家**官方原版程序**。它不冒充它们，也不自己另造一个 agent，只负责端茶、传话、记账。

<p align="center"><img src="docs/ui.png" width="860" alt="Fagio 的界面"></p>

## 它会做的事

| | |
|---|---|
| ☕ **一桌三席** | Claude / GPT / Gemini 同在一个列表，谁在忙、谁答完了，看标签后面的小灯就知道 |
| 🔁 **中途换人** | 聊到一半换一家接着聊，前情提要由 Fagio 整理好递过去 |
| 🗝️ **两边互通** | 旧对话直接搬进来；这里聊完，回官方软件也能接着聊 |
| 🎙️ **张嘴就行** | 边说边出字，常用人名会自动纠正 |
| ⏳ **发条余量** | 三家还剩多少额度、上下文用了多少，圆环一眼看完 |
| 🎯 **上紧发条** | 给它一个目标，它会一直做，直到完成、卡住，或者你喊停 |
| 🪟 **侧窗** | 窗口右边一排标签，网页、PDF、图片、代码、Markdown、Word、Excel、PPT 都能看。网页你和 AI 看的是同一页，你登录，它接着翻 |
| 📖 **念给你听** | 回复、文件、选中的一句话都能朗读，念到哪标到哪，中文和英式、美式、澳式英文可选 |
| 🔎 **翻旧账** | `Ctrl+F` 在一段对话里从头找到尾；对话每天自动备份，留最近三份 |
| 🧰 **机械臂** | 可以用浏览器、操作电脑，不想要就在设置里关掉 |

## 为什么叫 Fagio

<img src="docs/duo.jpg" width="300" align="right" alt="桑多涅与法洁欧">

名字来自《原神》里的**法洁欧（Fagio）**，它是「木偶」**桑多涅**身边的机关造物。

桑多涅在游戏里的介绍是这样写的：

> 愚人众执行官第七席，「木偶」，以数理解析事象之人，茶会上永不缺席的优雅淑女。

一位精通机关术的淑女，身旁站着一台安静、可靠、什么都会一点的自动机械。它不抢话，只在你需要的时候把事情做好。

我想要的 AI 助手，大概就是这个样子。

所以这个软件叫 Fagio，图标也是它。

<br clear="right">

## 上发条

需要 Windows 10 / 11、[Node.js](https://nodejs.org/) 22.16 以上，以及下面**至少一家**，装好并登录：

- [Claude Code](https://claude.com/claude-code)
- [Codex](https://openai.com/codex/)
- [Antigravity](https://antigravity.google/)

```bat
git clone https://github.com/Strelitzia573/fagio.git fagio
cd fagio
shell\build.cmd
shell\Fagio.exe
```

`build.cmd` 用的是 Windows 自带的编译器，不用另外装开发工具。想让它用浏览器和操作电脑，再多做一步：

```bat
cd tools
npm install
build.cmd
```

> 目前只在我自己的 Windows 11 上跑过。三家官方程序更新后，个别功能可能会暂时罢工。

## 机关内部

| 部件 | 用的是 |
|---|---|
| 核心 | Node.js，零第三方依赖；对话存在自带的 SQLite 里 |
| 界面 | 原生 JavaScript 和 CSS，没有用框架 |
| 外壳 | C# + WebView2，自己画的红黄绿按钮 |
| 接 Claude | 官方 `claude` 命令行 |
| 接 GPT | 官方 `codex app-server` |
| 接 Gemini | 官方 `agy acp` |
| 听写 | Microsoft Edge 自带的在线语音识别 |
| 浏览器 | 微软 [Playwright MCP](https://github.com/microsoft/playwright-mcp) |
| 公式 | [KaTeX](https://katex.org/) |

更细的用法和代码结构在 [使用手册](docs/manual.md)。

## 隐私

- 对话、设置、图片都在你电脑的 `data/` 里，**不会进这个仓库**。
- 登录由三家官方程序自己保管，Fagio 不读也不存。
- 服务只在本机开放，别的电脑连不进来。
- 你发的话会送到你选的那一家；用听写时，声音会送到微软。

## 茶会成员

点子、挑刺和验收：**Strelitzia573**。写代码：主要是 **Claude**，**Gemini** 和 **GPT** 也来帮过忙、审过稿。

## 声明

非商业的个人同人项目，与米哈游 / HoYoverse、Anthropic、OpenAI、Google 都没有关系，也未获其认可。

《原神》、桑多涅、法洁欧及相关图像的版权归米哈游所有，文中插图与图标为游戏内截图。All rights reserved by miHoYo. Other properties belong to their respective owners.
