# 中枢台 Zhongshu Desk

Han Yuchen · Eugene Finance

这是用来研究和把玩的：股票是一场谁有钱、谁有货的游戏。中枢是目的，分型、笔、线段和买卖点都只是看见中枢的手段。

This is for study and play. A stock is a game of who has the money and who has the shares. The hub is the aim; fractals, strokes, segments, and buy or sell labels are only ways to see it.

## 中文

### 是什么

中枢台是一个静态网页。打开就能看到 K 线、笔、线段和中枢。中枢画成色带，是画面上要看的东西。它可以列出自选的结构状态，也可以统计当前图上买卖点之后的涨跌，但不给选股建议，不模拟下单，没有账户，也没有信息流。

图上的一、二、三类买卖点是结构标注，不是交易信号。本站不是投资建议。

### 本地运行

需要 Node.js 22。

```bash
npm install
npm test
npm run dev
```

浏览器打开 http://127.0.0.1:47321 。

另外三条命令：

```bash
npm run lint
npm run typecheck
npm run build
```

`npm run build` 会先做类型检查，再把静态站点写到 `dist/`。

### GitHub Pages

`vite` 的 `base` 读环境变量 `VITE_BASE`。项目页一般是仓库名，首尾都要有斜杠：

```bash
VITE_BASE=/your-repo/ npm run build
```

把 `dist/` 交给 Pages 即可。不设变量时，base 是 `/`，适合用户页或本地预览。

仓库里的 GitHub Actions 按 test → lint（含 typecheck）→ build 的顺序跑。推到 `main` 且这三步都通过之后，才会再用 `VITE_BASE=/zhongshu-desk/` 构建，并发布到 GitHub Pages：https://hantrleko.github.io/zhongshu-desk/ 。Pages 的来源要选 GitHub Actions。

### 样例

三套日线都在 `src/data/fixtures.ts`。转折价格写在文件里，K 线由 `synthesize` 生成：影线上下各 0.5，转折之间留够距离，包含处理不会把分型抹掉。价格是编排的，不是成交。

| 样例 | 看什么 |
| --- | --- |
| 样例一 · 一个中枢 | 9 笔。笔中枢 ZD 107.50、ZG 128.50，延伸后 GG 140.50、DD 99.50，然后向上离开。低点 131.50 上有一个三买标注。 |
| 样例二 · 相邻中枢 | 第一个中枢 ZD 99.50、ZG 120.50，向上离开。第二个 ZD 139.50、ZG 148.50，还在区间里。成员不共用，价格区间也不重叠。 |
| 样例三 · 尚未成枢 | 只有两笔。没有第三笔，就没有中枢。分型和笔仍然画着。 |

这三套都还没有段中枢。样例一和样例二各有一段未完成的线段，图上是虚线。线段的结束和缺口规则在 `tests/segment.test.ts` 里用手写的笔序列核对。

选「周线」时，日线按 UTC 自然周收成一根。结构会变。这是级别变了，不是另一套行情。5m、15m、30m、1h 这些芯片在样例上不会拆出更细的价格，图上仍是日线。

图上的开关默认打开笔、线段、中枢和买卖点。买卖点是小号数字。全隐只藏这些图层，K 线还在。侧栏的缠论状态写出最后一笔、最后一段，以及现价相对当前中枢在上、在内或在下。最后一笔标成未确认，因为它还可以延伸。

### 公开行情

打开页面默认加载 300308（中际旭创）日线。标的框里可以填六位 A 股代码、sh/sz 前缀、.SS/.SZ 美股或港股代码。行情由浏览器直接请求公开接口，没有密钥，也不内置任何数据。

- **A 股**：先试腾讯 ifzq 的前复权 K 线，失败再试东方财富 push2his，之后才轮到 Yahoo（.SS/.SZ）。日线和周线各取约 800 根；分钟线取约 800 根但受数据源自身覆盖限制，东财分钟线通常只有最近几周。
- **美股**：先试东方财富（105/106 市场代码），失败依次试 Yahoo Finance 图表接口、allorigins 代理和 Stooq 日线 CSV。allorigins 是第三方代理，请求经过别人的服务器，可用性没有保证；它只是兜底，不是主链路。Yahoo 日线取两年，周线五年，分钟线按接口上限。
- **港股（.HK）**：走 Yahoo，失败再试 allorigins 和 Stooq。

超时、空表、HTTP 错误都会写在图上，然后回到当前样例。不完整的 K 线直接丢掉，不改写，也不补价格。时间戳保持来源原样，不换算成交易所时区。

### 算法

实现在 `src/engine/`。页面里的「方法说明」和这里是同一套规则。

1. **包含**。从前向后扫。向上合并取较高的高点和较高的低点，向下取较低的高点和较低的低点。只有一根时，由新 K 线定方向。高低都相同，按向下处理。
2. **分型**。合并后的 K 线上，顶分型的高点和低点都要严格高于左右。相等不算。
3. **笔**。顶和底的中心至少隔 4 根合并 K 线。起点必须是这段区间的极值，允许并列，并列时取后一个分型。终点默认用放宽口径：正常配对时也要是整段区间的极值；配不上时，只要求它是起点之后第 4 根合并 K 线起的极值，所以一笔的开头可以夹着一个不够成笔的更极端价位。打开「笔端点严格极值」后终点必须是整段极值。同向出现同等或更极端的分型，笔延伸到后一个。反向分型比当前笔的起点更极端时，先尝试取消当前笔、把上一笔延伸到新极值；延伸不成就保留原笔照常配对。某个端点被后续 K 线永久越过、再也无法配笔时会被丢弃，所以任意行情都能把笔算到序列末尾，不会出现后半段无结构。
4. **线段**。特征序列分型。向上线段看向下笔组成的顶分型，向下线段看底分型。第一、二元素有缺口时，这个分型不直接结束线段，要等反向特征序列也出现分型才确认结束。没有分型就留下未完成线段。不足三笔没有线段。第一段的方向取第一笔的方向。默认不检查前三笔是否有共同重叠；打开「线段须三笔重叠」后，开头的线段要滑到前三笔有重叠的位置才开始，没有重叠的未完成线段不画。
5. **中枢**。连续三笔或三段的重叠。ZG 是三高里的最低，ZD 是三低里的最高，必须 ZG > ZD。之后只延伸，不改 ZG、ZD。GG、DD 是全体成员的最高和最低。起点在区间内、终点越出的那一笔仍算延伸成员，GG/DD 会被它拉大；第一笔完全落在区间外才结束中枢，并成为下一中枢的候选。同一级别不共用成员。
6. **三买 / 三卖**。离开之后，第一段仍然整个停在区间外的反向笔。标注落在末笔或未完成线段上时标为待确认，图上用虚线空心框表示。
7. **背驰与一买 / 一卖**。中枢被离开后，拿离开段和同方向的进入段比 MACD(12,26,9) 柱面积：向下段只累加负柱，向上段只累加正柱。进入段取中枢第一个成员（方向相同时），否则取它前面那一段。离开段必须创出进入段以来的新低（新高），而且面积更小，才在离开段的端点标一买（一卖）。前一个中枢同向离开且与本中枢不重叠，记为趋势背驰，否则记为盘整背驰。MACD 还没算出来的开头部分不比较。
8. **二买 / 二卖**。一买之后先反弹一段，再回落一段；回落不破一买的低点，就在回落的低点标二买。二卖对称。二买和三买落在同一点时，图上合成一个标签。
9. **中枢扩展**。相邻的同级中枢，波动区间 [DD, GG] 有正宽度重叠，就合成一个高一级中枢，区间取这些波动区间的公共部分。后面的中枢只要还和这个公共部分重叠就继续并入。图上用金色细框画出，清单里在对应中枢下注明。
10. **走势类型**。扩展合并后的中枢算一个。连续两个以上、后一个整体高于前一个（DD 高于前一个的 GG）是上涨；整体低于是下跌；其余是围绕一个中枢的盘整。每个中枢只属于一个走势类型。后面还有走势类型的记为已完成；最后一个若在它最后的中枢上已经出现逆向的一类买卖点，记为“已出现背驰，可能完成”，否则记为未完成。
11. **多级别联立**。图层里的「大级别」把上一级别的笔中枢叠画到当前图上，灰墨色细框，区间是该中枢的 ZD–ZG，用来做区间套。对应关系：5 分钟看 30 分钟，15 分钟看 60 分钟，30 和 60 分钟看日线，日线看周线，周线没有上一级。样例数据的周线由日线合成；公开行情会另取一份上一级别的 K 线，取不到就不画。
12. **结构回放**。图下方的「结构回放」只保留前 N 根 K 线重新计算，可以逐根前进、后退、拖动或自动播放。每前进一根，会说明这一根带来的变化：新增了笔、线段、中枢、买卖点，末笔延伸，或前面的笔被改写。回放时所有读数都只基于已显示的 K 线。
13. **分享链接与导出**。网址会带上代码、周期、层级、图层、口径和语言，「复制链接」复制的就是当前视图。「导出 CSV / JSON」导出当前图上的笔、线段、中枢、扩展中枢、走势类型和买卖点，时间为 Unix 秒；CSV 是一张扁平表，用 `type` 列区分。
14. **行情缓存与自动刷新**。取到的公开行情存在浏览器本地：分钟线 1 分钟内、日线和周线 10 分钟内再次打开直接用本地那份，并在数据来源处注明。行情源都失败时显示上一次存下的数据，同样注明时间。在输入框里提交代码会跳过缓存重新取。「自动刷新」每 60 秒重新取一次，页面在后台或回放时暂停。
15. **力度与背驰口径**。「背驰与买卖点」里可以换力度的算法：MACD 柱面积（默认）、同号柱的最大值、斜率（每根 K 线的涨跌幅）、成交量合计。另有四个开关：背驰比例 0.9（离开段力度须小于进入段的 0.9 倍）、须回拉零轴（两段之间 DIF 穿过零轴或回到进入段 DIF 峰值的四分之一以内）、一买须两个中枢（只有趋势背驰标一买一卖，单中枢的盘整背驰改标“盘背买 / 盘背卖”）、二买回撤 ≤ 0.618。
16. **类二 / 类三买卖点**。打开后，二买之后仍守住一买且与二买重叠的回踩标类二买，最多两个；三买之后那一段先创出离开段以来的新高，再回踩且低点高于三买，标类三买。卖点对称。
17. **九段升级**。打开后，延伸到九段及以上、又没有并入扩展的中枢，记为高一级别中枢，区间沿用原来的 ZD–ZG。
18. **高级段**。把线段当作笔，用同一套特征序列规则再划一次，得到“线段的线段”。工具栏的「高级段中枢」按它找中枢、买卖点和走势类型。数据不够长时通常是空的。
19. **区间套**。对上一级别的每个一类买卖点，取它那一笔背驰段的时间范围，看当前级别在这个范围里有没有同方向的一类买卖点。右栏列出每一个是“已确认”还是“尚未出现”。工具栏的「联动」在主图下方并排画出上一级别的图，十字线按时间同步。
20. **曾现买卖点**。图层里的「曾现买卖点」逐根 K 线重算一遍，把出现过、后来又消失或移走的买卖点用虚线框加“曾”字画在当时的位置。
21. **本地 CSV 导入与结构摘要**。「工具 → 导入本地 CSV」读取日期、开、高、低、收、量（可选）几列，中英文表头、逗号 / 制表符 / 分号都认，至少 30 根；文件只在浏览器里解析，不上传。「复制结构摘要」把当前口径、结构数量、走势类型、最近中枢和最近买卖点写成一段文字放进剪贴板。

**可调口径**。图表设置里的「结构口径」的开关默认都保持原行为，选择存在浏览器本地：老笔 / 新笔（新笔的顶底中心至少隔 3 根合并 K 线，且两个中心之间至少有 3 根原始 K 线）、笔端点严格极值、线段须三笔重叠。另有「缺口算一根 K 线」（只对新笔）和「九段升级」。关掉「笔端点严格极值」就是允许次高、次低成笔。背驰和买卖点的开关见第 15、16 条；所有口径都会写进分享链接。

缠论门派在包含方向、笔的根数、缺口和中枢边界上并不一致。这是一套可以复核的实现，不是「官方缠论」。

步骤参照缠中说禅公开课里常见的定义。同类开源项目，例如 [waditu/czsc](https://github.com/waditu/czsc)（MIT），使用了相近的顺序。本仓库的代码是按这些规则写的，没有把第三方仓库整份拷进来。

### 图表与许可

本仓库的代码是 MIT，见 `LICENSE`。

K 线使用 [TradingView Lightweight Charts™](https://www.tradingview.com/) 5.x，Apache-2.0。页脚有署名和指向 tradingview.com 的链接。没有使用 TradingView Charting Library，也没有商业授权。说明见 `THIRD-PARTY-NOTICES.txt`。

### 产品边界

没有模拟盘，没有实盘下单，没有钱包，没有账户，没有社交信息流。

「扫描结构」只读固定的自选列表，按日线、笔级别给出每个代码的走势类型、现价相对最近中枢的位置和最近一个买卖点。它是状态清单，不排序、不打分、不筛全市场，不是选股器。

「形态统计」只统计当前图这一段历史：逐根推进，在买卖点第一次出现的那根 K 线收盘记录，再量 5、10、20 根之后的涨跌。样本很少，不含交易成本、滑点和仓位，不是回测，也不构成建议。

## English

### What it is

Zhongshu Desk is a static page for reading candles, strokes, segments, and hubs. The hub is drawn as a band. That is the thing on the screen. It can list the structure state of the watchlist and count what followed the marks on the current chart, but it gives no stock picks, no paper trading, no account, and no feed.

First, second and third class buy and sell marks are structural notes, not trade signals. This is not investment advice.

### Run locally

Node.js 22.

```bash
npm install
npm test
npm run dev
```

Open http://127.0.0.1:47321 .

Also:

```bash
npm run lint
npm run typecheck
npm run build
```

`npm run build` typechecks, then writes the static site to `dist/`.

### GitHub Pages

Vite reads `VITE_BASE`. A project site usually needs the repository name, with slashes on both ends:

```bash
VITE_BASE=/your-repo/ npm run build
```

Publish `dist/`. With the variable unset, base is `/`.

GitHub Actions runs test, then lint (including typecheck), then the production build. A push to `main` deploys only after those three pass, rebuilding with `VITE_BASE=/zhongshu-desk/` and publishing to GitHub Pages: https://hantrleko.github.io/zhongshu-desk/ . The repository Pages source has to be GitHub Actions.

### Lessons

The three daily series live in `src/data/fixtures.ts`. The turn prices are written there. `synthesize` builds the OHLC: a wick of 0.5 on each side, and enough bars between turns that inclusion does not erase the fractals. The prices are arranged. They are not prints.

| Lesson | What it shows |
| --- | --- |
| Lesson 1 · one hub | 9 strokes. Stroke hub ZD 107.50, ZG 128.50. After extension, GG 140.50 and DD 99.50. The hub then leaves upward. A third-class buy sits at 131.50. |
| Lesson 2 · adjacent hubs | The first hub is ZD 99.50, ZG 120.50, and leaves upward. The second is ZD 139.50, ZG 148.50, and is still inside its band. Members are not shared. The price bands do not overlap. |
| Lesson 3 · no hub yet | Two strokes. Without a third, there is no hub. Fractals and strokes are still drawn. |

None of the three lessons produces a segment hub. Lessons 1 and 2 each have one unfinished segment, drawn dashed. The segment ending rule and the gap rule are checked on hand-built strokes in `tests/segment.test.ts`.

Weekly view folds the daily bars by UTC week. The structure can change. That is a change of level, not a second quote. The 5m, 15m, 30m, and 1h chips do not invent finer prices on a lesson. The chart stays daily.

Layer switches default to strokes, segments, hubs, and buy/sell labels. The labels are small numbers. Hide-all removes those layers and leaves the candles. The Chan state panel shows the last stroke, the last segment, and whether the latest close is above, inside, or below the current hub. The last stroke is marked unconfirmed because it can still extend.

### Public quotes

The page opens on 300308 by default. The symbol box accepts six-digit A-share codes, sh/sz prefixes, and .SS/.SZ or .HK tickers. Quotes are requested by the browser from public endpoints. There is no API key and no bundled data.

- **A-shares**: Tencent ifzq adjusted klines first, then Eastmoney push2his, then Yahoo (.SS/.SZ). Daily and weekly pull about 800 bars each; minute bars pull about 800 but are limited by each source's own coverage — Eastmoney minute history only reaches back a few weeks.
- **US stocks**: Eastmoney (105/106 market codes) first, then the Yahoo Finance chart endpoint, then the allorigins proxy, then Stooq daily CSV. allorigins is a third-party proxy: requests pass through someone else's servers and availability is not guaranteed. It is a fallback, not the main path. Yahoo requests two years of daily and five years of weekly bars; intraday follows the API limits.
- **Hong Kong (.HK)**: Yahoo first, then allorigins and Stooq.

A timeout, an empty table, or an HTTP error is written on the chart, and the lesson comes back. Incomplete bars are dropped. They are not rewritten, and no price is filled in. Timestamps are kept as the source sent them.

### Algorithm

The engine is `src/engine/`. The in-app methods note states the same rules.

1. **Inclusion.** One forward pass. An up merge keeps the higher high and the higher low. A down merge keeps the lower high and the lower low. With a single bar so far, the incoming bar sets the direction. Equal highs and equal lows count as down.
2. **Fractals.** On merged bars, a top needs both a strictly higher high and a strictly higher low than each neighbor. Equality does not count.
3. **Strokes.** Top and bottom centers are at least four merged bars apart. The start must be an extreme of its span; ties are allowed and resolve to the later fractal. The end uses a relaxed rule by default: a normal pairing also needs the end to be the span extreme, but when that fails the end only has to lead the span from the fourth merged bar after the start, so a stroke may open with a more extreme price that was too short to be a stroke. With “Strict stroke ends” on, the end must be the extreme of the whole span. A same-kind fractal that is equally or more extreme extends the stroke to the later one. A counter fractal more extreme than the stroke start first tries to cancel the current stroke and extend the previous one to the new extreme; if that fails, the original pairing stands. An endpoint permanently exceeded by later bars and unable to pair is dropped, so strokes always reach the end of the series on any input.
4. **Segments.** Feature-sequence fractals. An up segment ends on an ungapped top fractal of its down strokes. A down segment ends on a bottom fractal. A gap between the first and second element does not end the segment by itself; the end is confirmed once the reverse feature sequence also prints a fractal. If no fractal appears, the tail stays unfinished. Fewer than three strokes produce no segment. The first segment takes the direction of the first stroke. By default the first three strokes are not checked for a shared overlap; with “Segment needs overlap” on, the opening segment slides forward until its first three strokes overlap and an unfinished tail without overlap is not drawn.
5. **Hubs.** The overlap of three consecutive strokes, or three consecutive segments. ZG is the lowest of the three highs. ZD is the highest of the three lows. ZG must be strictly above ZD. Later intersecting swings extend the hub and do not move ZG or ZD. GG and DD are the extreme of every member. A stroke that starts inside the band and ends outside still counts as an extending member and widens GG/DD; the first swing lying entirely outside ends the hub and may start the next one. Same-level hubs do not share members.
6. **Third-class labels.** After a leave, the first counter swing that stays entirely outside the band. A label that lands on the final unconfirmed stroke or unfinished segment is marked pending and drawn as a dashed hollow box.
7. **Divergence and first-class labels.** Once a hub is left, the leaving swing is compared with the entering swing of the same direction by MACD(12,26,9) histogram area: a down swing sums only negative bars, an up swing only positive bars. The entering swing is the first hub member when it points that way, otherwise the swing before it. The leaving swing must print a new low (high) since the entering swing with a smaller area; its end is the first-class buy (sell). It is a trend divergence when the previous hub was left the same way and does not overlap this one, otherwise a range divergence. Swings that start before the MACD exists are not compared.
8. **Second-class labels.** After a first-class buy, a rebound and then a pullback that holds above the first-class low is the second-class buy, at the pullback low. Sells mirror this. A second and third class label on the same point share one chart label.
9. **Hub expansion.** Neighbouring same-level hubs whose fluctuation ranges [DD, GG] overlap by a positive width merge into one higher-level hub whose band is the shared part of those ranges. A later hub joins while it still overlaps that band. The chart draws it as a thin gold frame and the list notes it under each member hub.
10. **Trend types.** Hubs merged by expansion count as one. Two or more in a row, each wholly above the one before (DD above the previous GG), are an uptrend; wholly below, a downtrend; anything else is a consolidation around one hub. A hub belongs to one trend type. A trend type followed by another is finished; the last one is “divergence seen, may be finished” when its final hub already carries a first-class mark against it, otherwise unfinished.
11. **Multi-level overlay.** The “Higher level” layer draws the stroke hubs of the level above onto the current chart as thin grey frames spanning that hub's ZD–ZG, for nested-interval reading. Mapping: 5m uses 30m, 15m uses 1h, 30m and 1h use daily, daily uses weekly, weekly has none. Lesson weekly bars are resampled from daily; live symbols fetch a second series for the higher level and draw nothing if it is unavailable.
12. **Structure replay.** “Replay” under the chart recomputes on the first N bars only; step forward or back, drag, or play. Each forward step says what that bar changed: new strokes, segments, hubs or marks, the last stroke extending, or earlier strokes being rewritten. Every reading during replay uses only the bars shown.
13. **Share links and export.** The address carries symbol, timeframe, level, layers, rules and language; “Copy link” copies the current view. “Export CSV / JSON” writes the strokes, segments, hubs, expanded hubs, trend types and marks on the chart, with times in Unix seconds; the CSV is one flat table keyed by a `type` column.
14. **Quote cache and auto refresh.** Public quotes are kept in the browser: a copy younger than 1 minute for intraday or 10 minutes for daily and weekly is reused and labelled as such under the chart title. When every feed fails the last saved copy is shown, with its time. Submitting a symbol in the box skips the cache. “Auto refresh” re-reads every 60 seconds and pauses in the background and during replay.
15. **Force and divergence rules.** “Divergence and marks” lets you change the force measure: MACD histogram area (default), the largest same-sign histogram bar, slope (percent move per bar), or total volume. Four switches: ratio 0.9 (leaving force below 0.9 of the entering force), zero-axis pull (DIF crosses zero or returns to within a quarter of the entering peak between the two swings), first class needs two hubs (only a trend divergence is a first-class point; a one-hub divergence is labelled a range buy or sell), and second-class retrace ≤ 0.618.
16. **Quasi second and third class.** When on, later retests after a second-class buy that still hold the first-class low and overlap the second-class swing are quasi second-class buys, at most two; after a third-class buy, a new high beyond the leaving swing followed by a pullback that holds above the third-class low is a quasi third-class buy. Sells mirror this.
17. **Nine-swing upgrade.** When on, a hub with nine or more members that is not already part of an expansion is reported one level higher, keeping its ZD–ZG band.
18. **Segments of segments.** Segments are treated as strokes and run through the same feature-sequence rules again. “Super hubs” in the toolbar finds hubs, marks and trend types on them. It is usually empty on short histories.
19. **Nested intervals.** For each first-class point of the level above, take the time span of its diverging stroke and look for a first-class point on the same side at the current level inside it. The dock lists each as confirmed or not yet seen. “Linked” in the toolbar draws the higher-level chart under the main one with the crosshair synced by time.
20. **Vanished marks.** The “Vanished marks” layer recomputes bar by bar and draws marks that appeared and later vanished or moved, dashed and prefixed “was”, where they stood.
21. **Local CSV import and text summary.** “Tools → Import local CSV” reads date, open, high, low, close and optional volume, with English or Chinese headers and comma, tab or semicolon separators, 30 bars minimum; the file is parsed in the browser and never uploaded. “Copy structure summary” puts the rules in force, structure counts, trend type, latest hub and recent marks on the clipboard as text.

**Adjustable rules.** “Structure rules” in chart settings holds the switches. Defaults keep the previous behaviour and the choice is stored in the browser: old / new stroke (new: centers at least 3 merged bars apart with 3 raw bars between them), strict stroke ends, and segment needs overlap. Also “Gap counts as a bar” (new stroke only) and “Nine-swing upgrade”. Divergence and mark switches are in items 15 and 16; every rule travels in the share link.

Chan schools do not agree on inclusion direction, stroke length, gaps, or hub edges. This is one implementation that can be checked. It is not “the official Chan.”

The order follows definitions commonly taught from the Chan Zhong Shuo Chan lessons. Open work such as [waditu/czsc](https://github.com/waditu/czsc) (MIT) uses a similar order. The TypeScript here was written to these rules. No third-party repository is copied in whole.

### Chart library and license

Code in this repository is MIT. See `LICENSE`.

Candles use [TradingView Lightweight Charts™](https://www.tradingview.com/) 5.x, Apache-2.0. The footer names the library and links to tradingview.com. The TradingView Charting Library is not used, and this project holds no commercial TradingView license. See `THIRD-PARTY-NOTICES.txt`.

### Product boundary

No paper trading, no live orders, no wallet, no accounts, no social feed.

“Scan structure” reads only the fixed watchlist, on daily bars at stroke level, and gives each symbol's trend type, last close against its latest hub, and latest mark. It is a state list: no ranking, no scoring, no market-wide filter, not a screener.

“Pattern statistics” covers only the history on the current chart: it walks bar by bar, records each mark at the close of the bar where it first appears, and measures the move 5, 10 and 20 bars later. Samples are few and ignore costs, slippage and sizing. It is not a backtest and not advice.
