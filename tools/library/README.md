# 批量入库与质量复核

## 增加曲目

1. 将已获许可的原始 MIDI、MusicXML 或 MXL 放入项目的 `sources/` 子目录。用相对路径记录文件名，保留原文件字节。
2. 在 `catalog/` 下放置一个 UTF-8 JSON 文件，内容为单个对象或数组。可以直接参照 [works.json](../../catalog/works.json) 中的 `mu40`、`mu540`、`mu1590` 和 `drill5` 条目。首批十首使用 `legacy` 引用原有数据，后续条目无需指定此字段。
3. 在项目根目录运行 `node tools/library/build.cjs`。脚本会扫描全部元数据并生成离线库、四级编谱、出处索引及检查结果。无需手改页面或脚本。开发机需有 Node.js，库中含 XML 时另需 Playwright 与 Chrome，用于在断网浏览器中复用项目的 DOMParser。普通用户直接打开 `index.html` 即可。

每条记录需提供唯一的 `id`（小写字母开头，可含数字和短横线）、`title`、`composer`、`category`、`period`、`instruments`、`skills`、`file`、`source`、`license`、`licenseUrl` 和出处 `url`。乐器和技巧用字符串数组。自编 CC0 练习可省略外部出处。作品编号用 `opus`。可写入 `download`、压缩包内的 `originalName`、`sha256` 和改编说明 `credit`。构建时核对指定哈希，并拒绝重复 ID、同名同编号作品或相同起音、时长与音高序列。

## 计时与版本

- `scope` 可为「全曲」或「全乐章」，范围以所列数字版本为准。单乐章版本仅收录该乐章。原 MIDI 只播放一次的反复段通常保留原顺序。完整性描述来源覆盖范围，分级改编会省略声部、降低密度或移动八度。
- 对照制谱底本填写 `pickup`（弱起长度，单位 tick）或 `padEnd`（补足末小节休止）。特殊小节可直接给出 `barTicks`，需包含零和终点。用 `measureNames` 自定义显示编号。肖邦夜曲的自由华彩占四个常规小节的时长，显示为 32a–32d。
- `segments` 是按演奏顺序排列的源 tick 区间，左闭右开，仅支持固定拍号和速度。萨蒂及埃克尔斯的两房依原谱展开，土耳其进行曲跳过第一结尾。转换后保留 `sourceSegments`。若需节选，使用 `excerpt: [首小节, 末小节]`，从 1 起算，包含两端，弱起占一个计数。不可与区间拼接同时使用。跨越截点的持续音会阻止入库。
- `melodyTrack` 可指定原谱中的优先旋律轨道，从零计数并包括 MIDI 指挥轨。未指定则沿用原编曲引擎的声部规则。

## 存档与判定

`data/library.js` 提供本地脚本形式的数字谱和全库版本索引。`arrangements/<id>.json` 保留来源、许可、时间精度、各难度设置和结果。每个音符行的含义见文件内的 `columns`，行号为零基目标编号。`mapping` 按零基原音编号索引，整数是目标行号，字符串是省略原因。原音编号对应离线库规范化后的序列。另有[机器可读报告](../../arrangements/review.json)和[曲目清单](../../catalog/README.md)。

原调 15 品下逐音比对音高、时值、映射、品位、持续音占弦、指序与最大跨度。逐小节重算四线谱的渲染时间片，检查连音合计和小节边界。硬性约束失败时将相关版本标为待审核，构建返回非零退出码。

以下任一情况也标为待审核，供人工复核。阈值是本项目的筛查规则，不代表绝对演奏极限。

- 相邻起音间隔小于 45 毫秒的次数达到全部起音的 3%，且至少 4 次。
- 相邻起音的首个按弦音在 120 毫秒内相差至少 6 品，两音均非空弦。
- 最高密度小节超过 42 个谱面时间片，或保留起音不足原谱的四分之一。指定旋律轨的单音版用该轨计算基准。
- 源文件解析产生警告，或两种难度的编配结果完全相同。

运行 `node tests/library.cjs` 复核前期配额、存档、筛选和九类代表曲目，`node tests/app.cjs` 断网渲染全库四级谱面，`node tests/engine.cjs` 检查 12–19 品及移调。运行 `node tests/seasonal.cjs` 逐版检查新增曲目的播放与技巧，并验证双语搜索、自有谱导入和人声选择。当前测试包含 68 首的数量与分组断言。

新歌元数据可用 `aliases` 数组、`singer`、`entryName`，设置 `featuredMelody: true` 后以 `melodyTrack` 指定主唱或高声部，`instrumentalTrack` 选填，均从 0 开始。技巧记录在存档版本的 `techniques` 数组中，每项为编曲音符下标与 H、P 或 S。取得授权后，可使用 `data/requests.js` 中对应的 ID 入库，界面会自动去掉该待补项，请同步更新清单及验收数量。

## P2.2

待补充项在 `data/ballads.js`，检索线索见 [P2.2 清单](../../catalog/p22.md)。取得可分发的底本后，在 catalog 下新增 JSON，沿用该条目的 ID，即可继承分类、目标版本、检索词和抒情编配规则。仍须提供实际作品作者、乐器、时代、技巧、文件、出处、许可与经核实的完整性。候选链接 `reference` 不能替代实际的 `url`。

轨道编号取自导入后 JSON 中 `source.lanes` 的零基下标，每项对应一个 MIDI 轨道与通道组合或一个 MusicXML 分谱与声部组合。设置主旋律 `melodyTrack` 和可选器乐旋律 `instrumentalTrack`。仅在逐段核实《First Love》1999 年原版底本后设置 `confirmed1999`，不可使用节选或未展开的反复。默认各版会标为待核听。逐句对照保存在各版 `comparison`，实际整体移调见 `settings.transpose`。用 `node tests/ballads.cjs` 检查检索、分轨、节奏、指法、试听和导出。测试音符仅验证程序，不作为实曲验收记录。
