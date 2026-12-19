# P2.1 圣诞音乐谱源

原文件、下载地址、作者、项目署名及许可见[入库元数据](../../catalog/seasonal.json)。全曲指指定底本的全部乐段演奏一遍，不按每段歌词循环。默认保留底本调性，按 High G 调整八度及指法。

## Mutopia 公版 MIDI

|数字谱|作品|录谱者|旋律选择|
|---|---|---|---|
|[1295](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1295)|Silent Night / Stille Nacht|Steve Dunlop|合唱高声部|
|[1223](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1223)|Joy to the World / Antioch|Steve Dunlop|合唱高声部|
|[1243](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1243)|The First Noel|Steve Dunlop|合唱高声部|
|[640](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=640)|O Holy Night / Minuit Chrétiens|Gérard Gréco|独唱和钢琴，钢琴补入引子与尾奏|

以上均按 Mutopia 作品页的 Public Domain 标记记录。合唱主旋律按对应 LilyPond 的 Soprano 声部核对。独唱版含与主音重叠的短倚音，编配优先保留正拍主音。密集伴奏按难度省略，未改动 MIDI。

## Paul Hardy’s Xmas Tunebook 2019 (2024)

[原谱和许可声明](https://pghardy.net/tunebooks/#xmas) · [ABC 合集](https://pghardy.net/tunebooks/pgh_xmas_tunebook.abc) · © Paul Hardy，原谱、转写 MIDI 与弦页尤克里里改编均按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 提供。请保留作者和来源、注明变更、仅限非商业使用，以相同许可共享改编。

|原曲编号|作品|转写说明|
|---|---|---|
|[10002](10002.abc)|Jingle Bells|主歌与副歌|
|[23001](23001.abc)|We Wish You a Merry Christmas|保留一拍弱起|
|[4002](4002.abc)|Deck the Halls|展开前四小节反复|
|[15006](15006.abc)|O Christmas Tree / O Tannenbaum|展开反复，保留弱起及不完全末小节|

ABC 文件仅提取对应曲目的谱和和弦，省略歌词。弦页按原谱音高、时值与和弦标记转写，第 1 乐器轨为原旋律，第 2 乐器轨是本项目编配的和弦与分解伴奏。转换脚本只适用于这四份底本。在项目根目录运行 `node tools/library/carols.cjs` 可重新生成这四份 MIDI，再用 `node tools/library/build.cjs` 构建曲库。
