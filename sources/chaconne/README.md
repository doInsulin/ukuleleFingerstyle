# 巴赫《恰空》BWV 1004

[Mutopia Project 第 1426 号](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1426)收录的《BWV 1004 Chaconne》是 Johann Sebastian Bach《第二无伴奏小提琴组曲》第五乐章。Hajo Dezelski 根据 Bach-Gesellschaft Edition 1879 Band 27.1 制谱。版本为 Mutopia-2019/05/30-1426，使用 LilyPond 2.18.2。

数字谱 © 2019 Hajo Dezelski，采用 [CC BY-SA 3.0 Unported](https://creativecommons.org/licenses/by-sa/3.0/) 许可。可查看[本地许可全文](CC-BY-SA-3.0.txt)。此处保存原始文件。提取的音符数据和基于本谱生成的尤克里里改编谱沿用相同许可，发布时请保留作品名、署名、来源、许可链接和改编说明。

| 文件 | 原始下载地址 |
| --- | --- |
| [源谱](bwv-1004_5.ly) | [Mutopia LilyPond](https://www.mutopiaproject.org/ftp/BachJS/BWV1004/bwv-1004_5/bwv-1004_5.ly) |
| [演奏数据](bwv-1004_5.mid) | [Mutopia MIDI](https://www.mutopiaproject.org/ftp/BachJS/BWV1004/bwv-1004_5/bwv-1004_5.mid) |

## 转换说明

以演奏数据中的 3085 个发音事件为准，保留原始起点、时值、音高、轨道号与力度。四个记谱声部在该 MIDI 中合为一条乐器轨，装饰奏法以 MIDI 实际发音为准。改编时会根据难度和品数筛选旋律与和声、调整音区、安排弦位及指法。

原谱的第 1 小节以两拍弱起，随后 256 个完整的 3/4 小节，编号沿用源谱注释。每四分音符 384 tick，每分钟 60 拍。第 133 小节从 D 小调转入 D 大调，第 209 小节转回 D 小调。总长 295680 tick。第 241 至 247 小节含十六分三连音。MIDI 文件本身没有弱起长度标记，此处通过原谱的 `\partial 2` 补足小节边界信息。

在项目根目录运行 `node tools/chaconne/build.cjs` 可离线校验文件哈希和全曲结构，并重新生成 `data/chaconne.js`。浏览器使用时无需运行该脚本。
