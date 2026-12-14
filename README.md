<img src="assets/icon.svg" width="64" height="64" alt="">

# Hookline 直播话术

给带货主播用的直播话术工作台（网页版）。按主播自己的框架写一整轮口播：场景开场 → 价格钩子 → 塑品 → 关注上车 → 过款式 → 算账上车，再配快讲版和弹幕快答。

- **话术库**：一份商品一份话术，内置“珂卡芙 5cm 牛皮鞋”示例。可以复制、导出 / 导入 JSON。
- **AI 生成**（只有带后端的 Cloudflare 版有）：填商品信息和话术框架，Claude 写出一整轮话术。价格、销量这些数字不让 AI 编，做成开播前要填的空。
- **开播前设置**：填真实价格，话术里的空自动补上，自动算折扣、省多少、每天多少钱；福利理由、保障只勾真实的，没勾的句子自动隐藏。
- **改稿**：每一段都能改，改过的句子有“已改”标记，可以一键恢复原稿。
- **提词器**：全屏自动滚动，调速、调字号、镜像、隐藏动作提示，支持键盘操作。
- **违禁词自检**：全部口播（含改稿）自动扫一遍，也可以粘贴任意文字检查。
- **PDF**：A4 打印版，第一页是开播前要填的表，用浏览器“打印 → 存储为 PDF”导出。

话术和填写的内容只存在当前浏览器（localStorage）里，不上传；换设备时在话术库里导出、再导入。

## 本地运行

需要 Node.js 22 以上和 pnpm 10。

```sh
pnpm install
pnpm dev
```

打开终端里显示的地址（默认 http://localhost:5173）。

- **不花钱试 AI 生成**：`pnpm dev:mock`。它会同时启动一个模拟的 Claude API，不管填什么都返回一份固定的“保温杯”话术，用来调试生成页面。
- **用真实的 Claude 生成**：把 `.dev.vars.example` 复制成 `.dev.vars`，填上 `ANTHROPIC_API_KEY`，再 `pnpm dev`。

```sh
cp .dev.vars.example .dev.vars
```

生成用的是 Claude Opus 5.5（`cloudflare.config.ts` 里的 `HOOKLINE_MODEL`，思考强度 `HOOKLINE_EFFORT`），流式输出，一份大约要几分钟。每次生成的费用按输出长度算，估计 0.5 到 0.9 美元，以账单为准。

## 发布到 GitHub Pages（免费静态版）

线上地址：https://hacksman.github.io/hookline/

- 只有前端，没有后端，所以**不带 AI 生成**：导航里不显示，打开 `/new` 会提示这是只读版。看话术、填价格、提词器、违禁词自检、PDF 都能用。
- 推到 `main` 就自动发布：`.github/workflows/pages.yml` 先跑测试，再 `pnpm build:pages`，然后发布到 GitHub Pages，一般一两分钟。
- **加新话术**：把话术 JSON 放进 `shared/samples/`，`pnpm test` 会检查格式和违禁词。提交推送后，大家刷新就能在话术库里看到。
- 网站在 `/hookline/` 子路径下，站内链接和图片地址的前缀由 `src/site.ts` 处理。GitHub Pages 遇到 `/hookline/s/...` 这类地址时返回 `404.html`（构建时从 `index.html` 复制），页面照常打开，只是状态码是 404。
- 本地预览静态版：先 `pnpm build:pages`，再 `pnpm preview:pages`，打开 http://localhost:4173/hookline/。

国内一般能打开 github.io，但偏慢，偶尔不稳。要更稳，或者要在线 AI 生成，就换成下面的 Cloudflare 部署，需要自己的域名。

## 部署到 Cloudflare

前端和 `/api/*` 都跑在一个 Cloudflare Worker 上（Vite 插件 v2 + `cf` 命令行）。

1. 登录 Cloudflare：`pnpm exec cf auth login`
2. 在项目根目录建一个 `.secrets.production`（已在 `.gitignore` 里），写两行：

   ```
   ANTHROPIC_API_KEY=你的 Claude API Key
   ACCESS_CODE=自己定一个访问码
   ```

   线上用的是你的 API Key，所以必须设访问码，只告诉要用的人；AI 生成页会让他们输入一次。
3. 部署：`pnpm exec cf deploy --secrets-file .secrets.production`

以后只改代码就直接 `pnpm run deploy`；要换密钥，改 `.secrets.production` 后再带上 `--secrets-file` 部署一次。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 本地开发 |
| `pnpm dev:mock` | 本地开发，AI 接模拟服务 |
| `pnpm test` | 跑测试（含和原型页面的逐字对比） |
| `pnpm run typecheck` | 类型检查 |
| `pnpm run build` | 构建到 `.cloudflare/output` |
| `pnpm run deploy` | 构建并部署到 Cloudflare |
| `pnpm run build:pages` | 构建静态版到 `dist/`（GitHub Pages 用，不带 AI 生成） |
| `pnpm run preview:pages` | 本地预览静态版 |

## 目录

```
shared/            前后端共用
  schema.ts        话术数据格式（hookline/script@1）
  engine.ts        话术引擎：变量替换、条件显示、算账、节日 / 生肖句、纯文本导出、违禁词扫描
  expr.ts          “这句什么时候说”的条件表达式（安全求值，不执行代码）
  normalize.ts     导入 / AI 结果的校验和修正；AI 格式 ⇄ 标准格式
  genschema.ts     AI 结构化输出的 JSON Schema（zod）
  standard.ts      每份话术都有的标准设置项、默认框架
  risk.ts          违禁词规则
  samples/         内置话术，每个 JSON 一份，自动出现在话术库里
src/               网页（React）
  site.ts          两种发布方式的开关：静态版不带 AI 生成，网站在子路径下
  pages/           话术库、工作台、AI 生成、打印版
  components/      设置面板、段落、提词器、违禁词、弹幕快答
worker/            Cloudflare Worker：/api/health、/api/generate（调 Claude，NDJSON 流式返回）
prototype/         最早的单文件原型，测试里用来逐字对比
scripts/           模拟 Claude API、dev:mock 启动脚本
tests/             测试
.github/workflows/ 推到 main 自动发布 GitHub Pages
```

## 话术数据格式

一份话术是一个 JSON（见 `shared/schema.ts`），主要部分：

- `fields`：开播前设置项。`check` 勾选、`number` / `text` 输入、`select` 下拉。下拉的每个选项可以带 `phrases`（句子变量），比如鞋跟选“坡跟”时 `{跟型句}` 换成坡跟的说法；“未确认”选项设 `unset`。
- `hooks`：几个开场，工作台里切换着用。
- `stages`：一整轮的各段，每段由若干 `blocks` 组成；`hooks: true` 的段放开场，`calc: true` 的段顶部放算账面板，`variants: true` 的块放款式卡片。
- 每一句 `{ t, x, when }`：`t` 是口播 / 互动 / 动作 / 注意，`x` 是文字（可含 `{变量}`），`when` 是显示条件，比如 `运费险 || 七天无理由`、`库存 > 0`、`!anyPerk`。

标准变量（门店价、各版本到手价、链接号、发货时效、保障、库存、称呼……）和引擎算出来的句子（`{价格句}` `{算账句}` `{每天句}` `{退换句}` 等）不用自己定义，见 `shared/standard.ts`。

## 示例话术的来源

内置示例“珂卡芙 5cm 粗跟小皮鞋”的说法参考了一份小红书 / 抖音真实说法调研：[docs/research/xhs-women-shoes.md](docs/research/xhs-women-shoes.md)（TikHub 采集）。话术由 DeepSeek 按调研改写，再经过人工审核和自动检查：`tests/samples.test.ts` 要求每份示例零格式警告、零违禁词。

主播亲身体验的句子（“我自己穿下来……”）只有勾上设置里的“我自己穿过这双”才会出现，没勾时显示客观说法。商品图在 `public/images/samples/kekafu/`，是 AI 生成的示意图，开播前建议换成实物照片。

后续计划见 [docs/roadmap.md](docs/roadmap.md)。
