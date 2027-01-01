# 同一批词，明天怎样复查排名

以下是人工构造的两日样例。代码只做本地算术，无需 Key，不会取数或创建日程。美元单价按 [公开价目](https://dataxapi.com/prices.json?ref=gh-seo-research-skills) 第 197 版核对，复跑前按接口编号更新。实际支出看每次回执。

## 先固定观察条件

```json
{"query":"coffee grinder","region":"US","lang":"en"}
```

把上面三项交给 `google_search.results.search`。另存报告条件为目标主机 `example.org`、默认设备、北京时间 2026-12-29 和 30 日各 09:00、最多 2 页。设备、日期和页深是报告条件，别把它们当成请求参数。此接口不接收 `device`，不能拆算手机和桌面排名。多语言按不同词表分开跑。

每天从第一页开始，只有拿到 `next_cursor` 才把它原样传给下一次的 `cursor`。无游标、空页或到第二页就停。把每条的页码、原始 `position` 和 URL 留下。按返回顺序跨页对完全相同的 URL 去重，从 1 起数自然结果，取主机名完全等于目标的第一条。广告、AI 引用不排进来。

| 采集时间（UTC+8） | 已读页数 | 去重后条数 | 首次出现 | 变化 |
|---|---:|---:|---|---|
| 12 月 29 日 09:00 | 2 | 18 | 第 8 条 | 首次记录 |
| 12 月 30 日 09:00 | 2 | 19 | 第 5 条 | 上升 3 位 |

第二次保留第一份文件，用词、地区、语言、设备组、目标主机和页深匹配。未出现写“前 19 条未见”，中途出错写“未取全”，都不填第 0 名或计算涨跌。

## 词数 × 地区数 × 设备组数 × 页深 × 天数

下面按 10 个词、美国和英国、默认设备、每天两页、连跑两天算。四种可选项填写整个期间的次数，独立加到预算里。

```bash
python3 -c 'from decimal import Decimal as D
keywords, regions, devices, depth, days = 10, 2, 1, 2, 2
assert devices == 1 and depth in (1, 2)
calls = keywords * regions * devices * depth * days
ai, ranked, backlinks, sites = 0, 0, 0, 0
cost = calls * D("0.0009") + ai * D("0.00192") + ranked * D("0.065") + backlinks * D("0.05") + sites * D("0.002")
print(calls, cost)'
```

输出 `80 0.07200`，即最多 80 次自然搜索，合计 $0.072。四项各加一次则共 $0.19092。80 是计划请求数。关键词月搜索量和网站月访问量各有自己的统计对象，不能据此换算。

| 任务及编号 | 输入和用途 | 一次预算 | 空页 / 查无预算 |
|---|---|---:|---|
| 自然搜索 `google_search.results.search` | 词、地区和语言，查看当次自然结果 | $0.0009/页 | $0.0009 / 不适用 |
| AI 概览 `google_search.ai_overviews.get` | `prompt` 与 `country=US`，单记状态和引用域名 | $0.00192 | 无列表页 / 不适用 |
| 域名关键词 `seo.domains.ranked_keywords.list` | `domain=example.org`、`region=US`、`lang=en`，看该域名有哪些词在排名 | $0.065/页 | $0.065 / 不适用 |
| 外链 `seo.backlinks.list` | 填域名或网址，记录链接出处 | $0.05 | $0.05 / 不适用 |
| [网站流量](../skills/bulk-website-traffic/scripts/site_traffic.py) | 填域名，看整站月访问量估算 | $0.002 | 无列表页 / 最高 $0.002 |

前四项没有单独的查无结果。有效空页按目录的 `charge_when_empty` 预算，域名没排上也可能返回这样的空页。网站流量查无按 `charge_when_not_found` 预算，未列明时保留单次上限，以回执为准。有效回答里的 `status=no_answer` 表示未触发概览，按一次回答算。目标主机没进结果也不能把成功搜索记成查无。

下一步需要整站流量时，在仓库根目录运行 [批量看站脚本](../skills/bulk-website-traffic/scripts/site_traffic.py) 的 `python3 skills/bulk-website-traffic/scripts/site_traffic.py --plan --lang zh example.org` 查看预算。它只负责网站流量部分。自然排名按上面的请求和两日报告另存。
