# 贝多芬《致爱丽丝》WoO 59

采用 [Mutopia-2015/08/18-931](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931) 中 Stelios Samelis 据 Breitkopf & Härtel 1888 年版制作的钢琴谱。数字版本标注为 [Public Domain（公有领域）](https://www.mutopiaproject.org/legal.html#publicdomain)，原声明保存在 `fur_Elise_WoO59.ly`。原样保存了 [MIDI](https://www.mutopiaproject.org/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.mid) 和 [LilyPond 文件](https://www.mutopiaproject.org/ftp/BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.ly)。

原 MIDI 依次写出两个反复段的第一和第二结尾，没有跳回反复起点。曲库按原 LilyPond 的两组反复记号及不同结尾展开。原文件 905 个音符，展开后 1041 个音符。保留装饰音及三连音，开头有八分音符弱起，随后按演奏顺序共 125 小节。末小节两拍，包含原谱结尾的八分休止符。每四分音符 384 tick，速度为每分钟 72 个四分音符。

| 展开后的起止 tick（左闭右开） | 对应原 MIDI 的起止 tick |
| --- | --- |
| 0–4608 | 0–4608 |
| 4608–8832 | 0–4224 |
| 8832–17472 | 4608–13248 |
| 17472–24960 | 5184–12672 |
| 24960–71808 | 13248–60096 |
| 71808–72000 | LilyPond 末尾休止符 |

曲库中的 `sourceSegments` 记录上表的五个音符区间。若 `start ≤ tick < end`，原始起音时间为 `tick - start + sourceStart`。可用原始起音时间、轨道和 MIDI 音高定位原音符。
