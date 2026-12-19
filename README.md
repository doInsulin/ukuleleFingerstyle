# 弦页 · 尤克里里指弹谱

> **项目状态：正在更新中...** 当前版本已支持离线编谱、试听和打印。

> **已知问题**　《First Love》当前版本在实际使用中发现问题，四个难度均待复核。具体小节与原因尚未定位，详见[校对记录](catalog/p22.md#first-love)。

在 Windows 上双击 [index.html](index.html)，用新版 Chrome 或 Edge 打开。请保留同级目录。程序不需要服务器、安装步骤或网络。点击出处或许可链接时才会打开外部网站。

## 使用

从左侧选曲，或导入本地 MIDI、MusicXML、MXL。顶部切换难度，进入「编谱设置」调整最高品位（12–19，默认 15）及移调（±12 个半音）。四弦到一弦固定为 G4、C4、E4、A4。点击音符定位，按空格播放或暂停。播放器左右跳转键按小节移动，进度条以原速时间为准。右上角可缩放、打印整曲或导出 JSON。

谱面从上到下为 A、E、C、G 弦。大数字是品位，0 表示空弦。小数字 1 到 4 分别表示食指、中指、无名指和小指。弧线连接的同弦音继续保持。和弦名由该时刻原谱的音级推断，指法图只画实际编配的弦位。圆圈为空弦，叉号为不弹，图左数字标起始品位。非规则 MIDI 时值会标出实际连音比例。

## 曲库筛选与审核

曲库共 82 首，每首提供四级难度。包含[原有 60 首](catalog/README.md)、[8 首圣诞音乐](sources/seasonal/README.md)和 [14 首日系曲谱](catalog/p22.md)。

搜索支持曲名、中文别名及歌手。「入门」筛选也匹配原曲库的「单音」。新谱中的 H、P、S 分别表示从前一个旋律音击弦、勾弦和滑音到标记音。试听用轻触和滑音变调近似这些奏法。

另有 [P2.1 的 22 首](catalog/pending.md)待补充，未计入曲库。搜索歌曲或筛选歌手，在待补充列表点击曲名，导入本人有权使用的数字谱。选择主旋律轨和可选的器乐轨，文件与曲名的对应关系需自行核对。本次打开期间可保留多首，原文件随 JSON 导出。顶部通用导入仍保留最近一份。

### 日系抒情曲目

选择「日系抒情」或按日语流行、日剧主题曲、日剧 OST 筛选。支持日文、中文别名、歌手和剧名检索。搜索「宇多田光 1999」可定位《First Love》。日系曲谱及试听存放在 `private/`，下载后请保留该目录。

《First Love》待校对版试听　[单音版](private/First-Love-melody.wav) · [标准指弹版](private/First-Love-standard.wav)

从待补充列表导入时，MIDI 按轨道和通道、MusicXML 按分谱和声部提供选择。请使用独立的单音主旋律，必要时另选单音器乐轨补入休止处。和弦混在同一旋律声部时请先分离。MIDI 的弱起可按四分音符数输入，例如八分音符填 0.5。请先展开反复，MusicXML 无独立时值的倚音仍会略去。保留原调优先，放不下整句时尝试最小幅度整体移调，仍超出音域则提示调整。不会为单旋律文件套用和弦模板，因此不同难度可能相同。

曲谱说明与 JSON 记录当前版本对指定轨的比较，《First Love》另列四版对照。乐句按换声部、呼吸停顿和小节边界长音推断。伴奏风险表示伴奏与旋律在时间上重叠且音高不低于旋律，实际声部平衡需试听。导入文件和曲名、曲式的符合程度仍需人工确认。

点曲库旁的「筛选」组合标签，同组任选其一，不同组同时满足。难度、最高品位和审核状态必须匹配同一个版本。最高品位按原调、15 品配置中实际用到的最高品统计。点选结果时优先沿用当前难度，否则打开首个匹配版本。点击谱面右上角的信息图标可查看四级审核结果。标为「待审核」的版本可以试听，自动检查未包含真人实弹。

新增曲目只需放入谱源和元数据，再运行 `node tools/library/build.cjs`。详见[批量入库与质量复核](tools/library/README.md)。

## 首批 10 首的版本与来源

曲名右上方的信息按钮可查看署名、范围与授权。原文件保存在下列资料目录。两首练习为本项目新编教学谱，直接以数字音符序列写成。

|曲目|范围|数字版本及许可|
|---|---|---|
|[恰空 BWV 1004](sources/chaconne/README.md)|全 257 小节，首节两拍|Mutopia 1426 · Hajo Dezelski · CC BY-SA 3.0|
|[无伴奏大提琴组曲第一号·前奏曲](sources/cello/SOURCE.md)|全 42 小节|Mutopia 517 · 公版|
|[C大调前奏曲 BWV 846](sources/wtc/SOURCE.md)|全 35 小节|Mutopia 5 · 公版|
|[查尔达什](sources/czardas/SOURCE.md)|第 1–12 小节|Paul De Bra 手风琴乐团版 · CC BY 4.0|
|[春之歌](sources/spring/SOURCE.md)|全 90 小节|Paul De Bra 手风琴四重奏版 · CC BY 4.0|
|[致爱丽丝](sources/elise/SOURCE.md)|弱起及 125 小节，反复展开|Mutopia 931 · 公版|
|[月光奏鸣曲·第一乐章](sources/moonlight/SOURCE.md)|全 69 小节|Mutopia 2101 · D 小调吉他二重奏版 · 公版|
|[第24首随想曲](sources/caprice/SOURCE.md)|主题第 1–12 小节，反复段演奏一次|Mutopia 2000 · Samuel Rummel · CC BY-SA 4.0|
|[C大调音阶练习](data/studies.js)|全 8 小节|弦页 · CC0 1.0|
|[分解和弦及换弦练习](data/studies.js)|全 8 小节|弦页 · CC0 1.0|

对于 CC BY-SA 曲目，编配谱沿用对应版本的相同许可。传播编配结果时请保留署名、改编说明和许可。曲库依据上述版本的音符与计时生成，编配会省略部分声部及密集起音，必要时调整八度。保留下来的音符沿用所选数字版本的起点与时值。和弦识别与指法采用规则计算，真实演奏速度和换把难度仍与手型、琴颈尺寸等有关。密集段落建议先减速。

## 数据与复核

- `src/import.js` 读取 0/1 型按拍计时的 MIDI、MusicXML 及 MXL。未标记弱起的 MIDI 依拍号分小节。MusicXML 按书写顺序导入，暂不展开反复，略去无独立时值的倚音，不支持微分音。
- `src/structure.js` 建立小节与变速时间表，按音区和声部连续性选取主音。`src/arrange.js` 处理难度、和声、移调及候选弦位。`src/fingering.js` 以有界动态规划选择指法，锁住持续音所占的弦与手指。`src/notation.js` 用本地 VexFlow 绘制四线谱。`src/playback.js` 以 Web Audio 合成拨弦音色。
- 导出的 `source.notes` 每项依次为起始 tick、时长 tick、MIDI 音高、轨道、力度。每四分音符 tick 数为 `source.ppq`。`structure` 保存小节与主音编号，`settings` 保存编配参数，`arrangement.notes` 保存结果。`mapping` 用零基下标关联原音与结果，省略音的目标编号为 null，附原因。`sourceSegments` 记录反复展开或跳过区段时的原始位置。导入谱的 JSON 另含 `originalFile` 原始字节，使用 Base64 编码。
- 本地依赖及许可见 [VexFlow 4.2.5](vendor/vexflow-LICENSE.txt)、[Bravura 字形](vendor/Bravura-LICENSE.txt)、[midi-file 1.2.4](vendor/midi-file-LICENSE.md) 与 [fflate 0.8.2](vendor/fflate-LICENSE.txt)。MIDI 解析器增加了浏览器全局导出。
- 开发验证可在本目录运行 `node tests/engine.cjs`。另有 `node tests/import.cjs`、`node tests/playback.cjs` 与 `node tests/app.cjs`，后者三项使用 Playwright 和 Chrome。日常使用无需这些开发工具。
