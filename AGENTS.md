# AGENTS.md

本仓库是黄姓取名筛选页（Vite + Framework7）。本文件规定**典故数据**的生成规则，供后续 Agent 修改语料时遵循。

## 目标

从古籍语料里，为字池中的每个两字名字找出处。一个名字的出处必须是**同一段文本内**的两个字：

| 档位 | 规则 | 强度 |
|---|---|---|
| 连用 | 两个字在原句里紧挨着，如「施于**松柏**」 | 最强 |
| 同句 | 两个字在同一句读单元内，不相邻，如「一枝**丹**桂四**兰**荪」 | 中 |
| 邻句 | 两个字分别在相邻的两个句读单元，如「明月**松**间照，清泉石上流」 | 最弱 |

## 目录约定

```
scripts/
  corpus.manifest.json   语料清单（书 → 文件、解析方式、排序权重）
  build_presets.py       生成 src/presets.json
  cache/                 每本书的匹配缓存（git 忽略）
.corpus/                 语料本体（git 忽略，不入库）
src/presets.json         产物，入库
```

`.corpus/` 通过 `scripts/corpus.manifest.json` 里的 `corpusDir` 定位，默认相对 `scripts/` 的 `../.corpus`。

## 加一本新书

1. 把纯文本（UTF-8）或 JSON 放进 `.corpus/`，例如 `.corpus/世说新语.txt`。
2. 在 `scripts/corpus.manifest.json` 的 `books` 里加一条：

```json
{ "book": "世說新語", "rank": 30, "parser": "text", "files": ["世说新语.txt"] }
```

- `book`：书名，会出现在前端出处里。
- `rank`：越小越优先。同一个名字命中多本书时，取 rank 小的。新增书时按质量插进合适的 rank，必要时把后面的 rank 依次后移。
- `parser`：`text` 纯文本（空行分段），`json`（自动递归取 `paragraphs` / `content` 数组），`novel`（小说体：只保留韵文与成语）。
- `files`：相对 `corpusDir` 的路径，支持通配符，如 `"tang.*.json"`。

3. 跑一次生成：

```
python scripts/build_presets.py
```

只有新书会被扫描，旧书命中缓存（文件大小和 mtime 不变即跳过）。想强制重扫某本书，删掉 `scripts/cache/<书名>.json`。

### novel 模式（四大名著这类小说）

小说的叙述句不算出处。`novel` 解析器只保留两类文本：

1. 韵文：连续 4 句以上、每句 5 或 7 字、不含“的了着道说曰云”等叙述字的句串（诗、词、曲、赋）
2. 成语：整句与 `.corpus/idiom.json` 的四字成语完全一致

邻句档位只在同一段韵文内部成立，叙述文不参与。要放宽或收紧，改 `build_presets.py` 的 `novel_seq()`，并把 `CACHE_VERSION` 加一。

## 质量门（写在 build_presets.py 里）

- 名字必须能由字池按组合规则拼出：火+木、木+火、木+木，且两字不同。不合规的对直接丢弃。
- 连用：任何书都收。
- 同句：只收 `rank <= 31`（到全宋词）。
- 邻句：只收 `rank <= 29`（到宋词三百首）。
- 同一个名字最多保留 3 条，各自来自不同的书，排序：档位 → 书 rank → 句子长度。

改质量门就改 `build_presets.py` 的 `main()` 里那段 `if tier == ...` 判断，并把 `CACHE_VERSION` 加一。

## 产物格式

`src/presets.json`：名字 → 条目数组（最多 3 条，按强度排序）。

```json
{"松柏":[["诗经","頍弁","","茑与女萝，施于松柏","连用"]]}
```

每条依次是：书、篇名、作者、原句、档位。前端按名字直接查表，`PRESETS[name][0]` 是最强的一条。

## 前端消费

- `src/app.js` 里 `import PRESETS from './presets.json'`。
- 主列表行：名字 `.item-title`，拼音/五行 chip/笔画 chip 在 `.item-subtitle`，出处逐条 `.item-text`，匹配字加粗。
- 筛选面板「出处」：`pt` 参数，-1 不限，0 连用，1 同句，2 邻句，按每个名字的最强档位判断。
- 排序「出处优先」：`so=1`，先按档位排，没出处的排最后。
- 筛选面板底部有一块静态书名清单，由 `PRESETS` 里的书去重生成，改语料后自动更新。

## 不要做的事

- 不要把 `.corpus/` 或 `scripts/cache/` 提交进仓库。
- 不要在 `src/presets.json` 里手工改单条，重跑脚本即可。
- 不要在前端实时检索语料，语料有 40MB+。
- 不要把相邻两句以外的关联（隔句、跨段、跨书）算作出处。
