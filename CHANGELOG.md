# Changelog

## 1.14.1

- 类三买卖点收紧：两次回踩之间须创出离开段以来的新高（新低），且第二次回踩优于三买（三卖）。
- 联动图的时间范围跟随主图缩放和拖动。
- 页面内“研究口径”补上可调口径、九段升级、高级段、区间套、联动和曾现买卖点。
- 窄屏下图表设置弹层不再伸出窗口右侧。

- Quasi third-class marks are stricter: a new extreme beyond the leaving swing between the two tests, and a second test that holds beyond the third-class point.
- The linked pane follows the main chart's time range.
- The in-page method notes cover the adjustable rules, nine-swing upgrade, higher segments, nested intervals, the linked pane and vanished marks.
- The chart settings popover stays inside the window on narrow screens.

## 1.14.0

- 力度可选 MACD 面积、柱峰值、斜率、成交量；新增背驰比例 0.9、须回拉零轴、一买须两个中枢（盘整背驰另标）、二买回撤 ≤ 0.618、类二 / 类三买卖点。默认全部关闭，行为不变。
- 九段升级；“线段的线段”作为第三个层级，有自己的中枢、买卖点和走势类型；新笔可把缺口算一根 K 线。
- 区间套：上一级别一类买卖点的背驰段内，当前级别是否出现同向一类买卖点；「联动」并排显示上一级别图表，十字线同步。
- 「曾现买卖点」图层、本地 CSV 导入、复制结构文字摘要。
- 宣纸浅色主题、全史走势带、专注模式、右栏判词。

- Force measure: MACD area, histogram peak, slope or volume; ratio 0.9, zero-axis pull, first class needs two hubs (range divergence labelled apart), second-class retrace ≤ 0.618, quasi second and third class marks. All off by default.
- Nine-swing upgrade; segments of segments as a third level with its own hubs, marks and trend types; gaps can count as a bar for new strokes.
- Nested intervals: whether the current level prints a same-side first-class point inside the higher level's diverging stroke; a linked higher-level chart with a synced crosshair.
- Vanished-marks layer, local CSV import, structure summary as text.
- Paper theme, full-history overview strip, focus mode, verdict heading.

## 1.13.0

- New "ink and cinnabar" design language: warm ink background, paper-white text, cinnabar and jade for direction, one gold accent; serif headings and seal, monospace figures.
- Single toolbar; watchlist collapses to a narrow rail (opens on demand and when a scan runs); the chart takes the freed width.
- Symbol, last price and change sit in the chart header; trend, position and latest mark read as one line beneath.
- Right dock leads with the current reading and the hub list; statistics follow. Daily/weekly comparison moves into the dock.
- Chart: hollow rising candles, quieter grid, strokes in paper white, segments in gold, hubs as filled bands with ZG/ZD edge labels, buy/sell marks as small seals (filled when confirmed, outlined while pending).
- Pattern statistics show the mean move and the in-favour rate on two lines per horizon.
- A failed request on an empty chart names the requested symbol and centres the notice; the higher-level frame keeps its label on screen; the settings panel fits phone widths.

## 1.12.0

- 右栏改为“结构 / 行情与指标”两个页签，默认显示结构。
- 图表上方新增状态条：走势类型、相对最近中枢的位置、最近买卖点。
- 层级切换移到工具栏；自动刷新、复制链接和导出收进“工具”菜单；图表设置按视图、图层、配色、口径分组。
- 中枢色带加深并标出上下沿；扩展中枢和大级别中枢加入图例；指标名称移到各副图左上角。
- 新增红涨绿跌配色，A 股默认启用，可在图表设置里切换。
- 自选栏加宽，扫描结果里的买卖点显示为标签；最小字号提到 12px。

- The side panel has Structure and Quote tabs, structure first.
- A status strip above the chart shows trend type, position against the latest hub and the latest mark.
- Level switch sits in the toolbar; refresh, share and export moved into a Tools menu; chart settings are grouped.
- Stronger hub bands with edge prices, legend entries for expanded and higher-level hubs, pane names in each pane corner.
- Red-up colors, on by default for A-shares, switchable in chart settings.
- Wider watchlist with mark badges; smallest text is 12px.

## 1.11.0

- 新增自选结构扫描：列出每个自选的走势类型、相对最近中枢的位置和最近买卖点。
- 新增形态统计：逐根推进记录买卖点首次出现的位置，统计之后 5/10/20 根的涨跌。
- 新增行情本地缓存和自动刷新；行情源失败时显示上次缓存并注明。
- 修复：前复权周线早期价格为负时整段行情被拒绝，导致周线和日周对照取不到数据；现在从最后一根非正价格之后开始。
- 更新产品边界说明。

- Added the watchlist structure scan.
- Added walk-forward pattern statistics for marks at 5/10/20 bars.
- Added a local quote cache and auto refresh; a saved copy is shown and labelled when feeds fail.
- Fixed: forward-adjusted weekly history with negative early prices was rejected whole, leaving weekly charts and the daily/weekly comparison empty; the series now starts after the last non-positive bar.
- Updated the product boundary.

## 1.10.0

- 新增结构回放：逐根推进 K 线，说明每一根带来的笔、线段、中枢和买卖点变化。
- 分享链接现在带上周期、层级、图层、口径和语言。
- 新增 CSV / JSON 结构导出。

- Added structure replay: step through bars and see what each one changed.
- Share links now carry timeframe, level, layers, rules and language.
- Added CSV / JSON structure export.

## 1.9.0

- 新增多级别联立：把上一级别的笔中枢以蓝色细框叠画到当前图上，可在图层里开关。

- Added the multi-level overlay: stroke hubs of the level above are drawn on the current chart as thin blue frames, with a layer switch.

## 1.8.0

- 新增中枢扩展：相邻同级中枢波动区间重叠时合成高一级中枢，图上以金色细框显示。
- 新增走势类型：按中枢位置关系判定上涨、下跌、盘整，并标出已完成、可能完成或未完成。

- Added hub expansion: neighbouring same-level hubs with overlapping fluctuation ranges merge into a higher-level hub, drawn as a thin gold frame.
- Added trend types: uptrend, downtrend or consolidation from hub positions, with finished, may-be-finished or unfinished state.

## 1.7.0

- 新增 MACD 面积背驰：离开段创新高或新低但柱面积小于进入段时，标一买 / 一卖，并区分趋势背驰和盘整背驰。
- 新增二买 / 二卖：一类买卖点之后不破该点的回试。
- 结构清单里每个中枢列出它的全部买卖点，一类买卖点附带两段面积。

- Added MACD area divergence: a leaving swing with a new extreme and a smaller histogram area than the entering swing gets a first-class label, tagged trend or range divergence.
- Added second-class labels: the retest that holds the first-class extreme.
- The structure list shows every mark of a hub; first-class marks include both areas.

## 1.6.0

- 新增「结构口径」开关：老笔 / 新笔、笔端点严格极值、线段须三笔重叠。默认保持原行为，选择保存在浏览器本地。
- README 的笔和线段说明改为与实现一致：写明放宽的笔终点规则和缺口线段的反向确认。
- 行情请求的超时现在覆盖响应体，响应体迟迟不到也会切到下一个数据源。
- 更新开发依赖以消除 npm audit 告警。

- Added “Structure rules” switches: old / new stroke, strict stroke ends, and segment needs overlap. Defaults keep the previous behaviour; the choice is stored in the browser.
- README stroke and segment rules now match the implementation, including the relaxed stroke-end rule and reverse confirmation of gapped segments.
- The quote timeout now covers the response body, so a stalled body falls through to the next source.
- Updated dev dependencies to clear npm audit findings.

## 1.5.0

- 修复笔在真实行情上中途停摆：端点允许并列极值（并列取后一个分型），反向分型比当前笔起点更极值时回溯改写前一笔，被后续 K 线永久越过的端点丢弃重试。任意输入都能把笔算到序列末尾，线段、中枢和三买三卖不再缺失。
- 三买、三卖落在末笔或未完成线段上时标为待确认，图上用虚线空心框表示，列表注明「尚未确认」。
- 行情历史拉长：腾讯约 800 根、东方财富约 1000 根（此前 320），日线、周线、分钟线同口径。300308 日线现在能算出段中枢。
- 文档同步新口径：笔的并列极值与回溯规则、中枢成员口径（起点在区间内、终点越出的笔算延伸成员，GG/DD 被它拉大）、待确认标注、数据源链路与 allorigins 代理说明；修正 research-workstation 中 keepValidBars 排序去重的描述。
- 新增测试：跌破起点后创新高、等价双顶两个合成回归；801 根真实 300308 日线 fixture 断言笔覆盖到末尾；随机游走性质测试锁定端点交替、区间极值与尾部覆盖。

- Fixed strokes stalling mid-series on real quotes: endpoints may now tie (the later fractal wins), a counter fractal more extreme than the stroke start triggers a tentative rewrite of the previous stroke, and endpoints permanently exceeded by later bars are dropped. Strokes now reach the end of the series on any input, so segments, hubs and third-class marks no longer go missing.
- Third-class marks landing on the final unconfirmed stroke or an unfinished segment are flagged pending and drawn as dashed hollow labels; the hub list notes they are not yet confirmed.
- Quote history is longer: about 800 bars from Tencent and 1000 from Eastmoney (previously 320), across daily, weekly and intraday. The 300308 daily chart now produces a segment hub.
- Docs updated to the new rules: tied stroke extremes and backtracking, the hub member convention (a stroke starting inside and ending outside still extends the hub and widens GG/DD), pending marks, the data-source chain and the allorigins proxy caveat; corrected the research-workstation note on keepValidBars sorting and deduplication.
- New tests: synthetic regressions for a dip below the stroke start followed by a higher high, and equal double tops; an 801-bar real 300308 daily fixture asserting coverage to the tail; a random-walk property test locking endpoint alternation, span extremes and tail coverage.

## 1.4.0

- 重构为可读性优先的技术研究工作台：明确指定中文无衬线字体（含 Linux Noto Sans CJK SC），取消全局等宽观感；分层工具栏、图表设置弹层及移动端「行情与研判」。
- 新增基于真实 K 线的技术研判：MA20 与相邻均线方向、乖离、DIF/DEA、末根相对前 20 根均量；不足样本与缺失量明确留空。
- 新增关键价位及距离：不含末根的前 20 根高低点、最近中枢上下沿，按距末根收盘的绝对幅度排序；支持定位与参考线，标注待确认结构。观察条件同时说明失效边界。
- 日周独立取数并列展示，每栏披露来源、K 线日期及延迟；次周期失败与过期异步结果不影响主图。不将日线冒充分钟线，不对公开周线重复聚合。
- 全面调整中英文研究口径及风险表述，区分指标与缠论、快照与末根收盘；请求失败保留原标的、周期和图表。修正图例重复、来源截断及价格轴预留宽度。
- 缠论引擎、行情适配器、CI 与部署配置未变；新增计算、缺失数据、语言与异步安全测试。

## 1.3.0

- 默认不再把全部历史装进主图：首次打开或换标的、换周期时，先看最近约 90 根 K 线，价格轴按可见范围缩放，近处的柱体铺满主图。需要看全部历史时，用工具栏里的「看全部」；「全显 / 全隐」仍然只开关图层。
- 收紧工具栏和图表上方的说明：桌面尽量一行，窄屏第一行放品牌、代码和市场，其余芯片单行横滑。图题下只留一句短说明和一行来源、最后一根与延迟；图例收成细条，并写在「怎么看」里。
- 右侧行情板和「现在怎样」改成交易终端的密度：等宽数字、右对齐、细分割线，少一层卡片。自选行更紧，选中更明显。品牌去掉衬线和宽字距。绿涨红跌不变。

- The default viewport no longer fits the entire history. On first load, and when a symbol or timeframe is loaded, the chart shows about the last 90 bars and autoscales price to that window, so recent candles fill the pane. “Fit all” shows the full history. “All / None” still only toggle layers.
- The toolbar and the chrome above the chart are tighter. The desktop bar stays to one row when it can; on a narrow screen the brand, symbol, and market stay on the first row, and the remaining chips scroll sideways as a single row. Under the title, a short stage line and one quiet source / last-bar / delay line remain. The legend is a compact strip and is also listed in “How to read.”
- The quote board and the “What’s happening” dock use terminal density: tabular numbers, right-aligned values, hairline separators, and fewer nested cards. Watchlist rows are denser, with a stronger selected state. The brand is quieter sans-serif, with little letter-spacing. Green-up / red-down is unchanged.


## 1.2.0

- 用语改成好读的完整句子：保留“笔”“线段”“中枢”这些词，但先用白话解释。右侧「现在怎样」先给一段阅读，再列最近一笔、当前线段和震荡区间的上沿、下沿。图题下有一句短说明；窄屏仍显示，最多三行。
- 图层和层级芯片改成「笔 / 线段 / 震荡区 / 买卖点」和「按笔看 / 按线段看」，并加上简短提示。列表标题改为「震荡区间 1 · 按笔构成」。计数不再写 BI、ZS、BSP。
- 默认打开中际旭创（300308），并把它放在自选最前，同时带上茅台等默认名称。地址栏 `?symbol=` 优先，其次是本地记下的代码，读行情成功后会写回地址栏和本地存储，方便分享。
- 收紧右侧结论区，避免「现在怎样」列表最后一行被裁切。窄屏抽屉铺满主图区域，不再露出底下的计数行；页脚改显示学习免责声明，不再被长版权说明挤掉。

- Copy is written as complete sentences. The technical terms stay, but they are explained in plain language first. The dock’s “What’s happening” block leads with a reading, then a definition list with the latest stroke, the current segment, and the range’s upper and lower edges. A short sentence sits under the chart title and remains visible on a narrow screen, clamped to three lines.
- Layer and level chips now read “Stroke / Segment / Range / Buy/sell” and “Read by strokes / Read by segments,” with short tooltips. Hub cards are titled “Range 1 · built from strokes.” Counts no longer use BI, ZS, or BSP.
- The desk opens on Zhongji Innolight (300308), lists it first in the watchlist, and shows default names for the A-share symbols. A `?symbol=` query wins, then the locally stored ticker. A successful quote is written back to the URL and to localStorage so the page can be shared.
- The right-hand reading dock is tighter so the last definition-list row is not clipped. On a narrow screen the drawer covers the chart area instead of leaving the count line showing through, and the footer keeps the study disclaimer instead of only the long chart credit.

## 1.1.0

- 终端布局：近黑全屏主图、细工具条、左侧自选、右侧行情板与缠论结论。K 线按参考图用绿涨红跌，柱体更宽。笔、线段、中枢、三买、三卖标在摆动旁。有成交量时画出量柱，MACD(12,26,9) 作为指标副图，不是缠论。可选 MA(5/10/20)。
- 默认读取 A 股 600519 日线的公开行情，不再自动打开教学样例。A 股走腾讯 / ifzq 与东方财富；美股走东方财富、Yahoo，以及浏览器跨域时的 allorigins 代理，日线仍可再试 Stooq。不会使用损坏的腾讯美股历史，也不会编造价格。全部来源失败时列出原因，教学样例只作为二次按钮。
- 窄屏下主图在前，自选和右侧栏收进底部面板，不为了塞进手机而缩小整台终端。

## 1.1.0

- Terminal layout: a nearly black full-bleed chart, a thin toolbar, a left watchlist, and a right dock with a real quote board then the Chanlun readout. Candles follow the reference coloring, green up and red down, with wider bodies. Stroke, segment, hub, and third-class labels sit next to the swings. Volume appears when the feed supplies it. MACD(12,26,9) is an indicator pane, not Chanlun. MA(5/10/20) is an optional layer.
- The desk opens on the public daily series for A-share 600519, not a teaching lesson. A-shares try Tencent / ifzq then Eastmoney. US symbols try Eastmoney, Yahoo, and Yahoo through allorigins when the browser blocks CORS; daily bars may still try Stooq. Broken Tencent US history is rejected. No price is invented. If every source fails, the page lists the reasons; a lesson is only a secondary button.
- On a narrow screen the chart stays first. The watchlist and the right dock collapse into a bottom panel. The desktop layout is not scaled down as a whole.


## 1.0.2

- 样例与公开行情、实际周期、最后一根时间（UTC，取自 K 线）和失败回退写在图上。样例上的分钟周期不可选，也不会假选中。
- 周线没有结构、样例三尚未成枢时，侧栏给出空状态说明，不补画笔或中枢。
- 图上三买、三卖用文字标在峰谷旁。最后一笔改为虚线，与已确认笔区分。图例与之一致。
- 语言切换只显示对应简介。右侧先给结论、再列中枢。窄屏下主图仍占主要高度，控件换行，不为了塞进手机而缩小整台终端。
- 390 宽屏幕上，读取、语言和方法说明放在同一行，标的与代码并排；简介默认两行、可展开。来源、实际周期和非实时说明仍写在图上。

## 1.0.2

- Lessons and public quotes, the actual timeframe, the last bar's UTC stamp from the series, and a failed-quote fallback are written on the desk. Minute chips cannot be selected on a lesson.
- Weekly series with no structure, and lesson 3, show an empty-state note. No strokes or hubs are invented.
- Third-class buy and sell labels are words placed beside the valley or peak. The last stroke is dashed. The legend matches the chart.
- The language switch shows only one intro. The side panel leads with the reading, then the hub list. On a narrow screen the chart keeps most of the height, controls wrap, and the desk is not scaled down as a tiny terminal.
- At a 390-wide screen, Read, language, and Methods share one row, and the symbol and ticker sit side by side. The intro starts as two lines and can be expanded. Source, actual timeframe, and the non-realtime note stay on the desk.

## 1.0.1

- 图上增加图层开关：笔、线段、中枢、买卖点，以及全显 / 全隐。默认都打开，买卖点只用小号数字。
- 中枢改成灰色虚线带。笔是白线，线段是蓝色虚线。
- 侧栏改为缠论状态：笔和线段的方向与是否确认，当前中枢的 ZG—ZD，以及价格在带内、带上或带下。点一条中枢仍会在图上标出。
- 周期芯片为 5m / 15m / 30m / 1h / D / W。样例只有日线，更细的周期不会编造 K 线。

## 1.0.0

- 中枢台第一版。包含、分型、笔、线段、中枢都在本仓库的 TypeScript 里计算，并用样例锁定结果。
- 图以中枢矩形为主，笔是折线，未完成的线段是虚线。三买、三卖只作小声的结构标注。
- 三套本地日线样例，不联网也能看。公开行情只试 Yahoo 与 Stooq，失败就回到样例，不编造价格。
- 图表使用 TradingView Lightweight Charts™（Apache-2.0）。没有使用 Charting Library，也没有商业授权。

## 1.0.1

- Layer switches for strokes, segments, hubs, and buy/sell labels, plus show-all and hide-all. All start on. Buy/sell marks are small numbers.
- Hubs are gray dashed bands. Strokes are white. Segments are dashed blue.
- The side panel is Chan state: direction and confirmation for the stroke and the segment, the current hub’s ZG—ZD, and whether price is above, inside, or below. Clicking a hub still highlights it.
- Timeframe chips are 5m / 15m / 30m / 1h / D / W. Lessons are daily, so a finer chip does not invent bars.

## 1.0.0

- First release of Zhongshu Desk. Inclusion, fractals, strokes, segments, and hubs are computed by the TypeScript in this repo, and the lessons lock the results.
- Hub rectangles lead the chart. Strokes are polylines. An unfinished segment is dashed. Third-class labels stay quiet.
- Three local daily lessons, usable offline. Public quotes try Yahoo and Stooq only. A failure returns to the lesson and does not invent a price.
- Charts use TradingView Lightweight Charts™ (Apache-2.0). The Charting Library is not used, and there is no commercial license.
