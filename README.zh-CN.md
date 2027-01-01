# 对手的客户是从哪来的？给 AI 用的竞品和网站流量调研技能

**[English](README.md)**

装进 Claude Code、Codex、Cursor、WorkBuddy 这类 AI 里，说一句话就能跑；每个技能就是一个 Python 脚本，自己跑也行。

| 技能 | 你给什么 | 拿到什么 | 多少钱 |
|---|---|---|---|
| [看透一个对手](skills/competitor-teardown/SKILL.md) | 一个对手的网址 | 一页报告：访客从哪来、靠哪些词和页面、在投什么广告、别人夸什么骂什么、AI 推不推荐它 | 约 $0.15；快查版 $0.03 |
| [批量看站](skills/bulk-website-traffic/SKILL.md) | 1 到 100 个网址 | 每站一行：月访问量、三个月走势、国家、渠道、AI 带来的占比，可加域名权重（DR）和美国自然搜索流量 | 每站 $0.002 |
| [扒差评找机会](skills/pain-point-finder/SKILL.md) | 1 到 5 个同类产品 | 用户说哪里不好、原话和出处、有没有人说相反的、每条一个待验证的假设，外加有人在谷歌搜什么 | 三个产品约 $0.08 |

每个数、每句原话都带原链接。装了 Python 3.9 就能用。数据来自 [DataXAPI](https://dataxapi.com/zh/?ref=gh-seo-research-skills)，按次付费，失败不收费。

```bash
npx skills add data-x-api/seo-research-skills
```

[领 Key](https://dataxapi.com/zh/signin/?button=gh-seo-research-skills)，不用绑卡。试用额度够快查 3 个对手，或者查 50 个网站的流量，或者扒一次三个产品的差评。

## 连查两天自然排名，先算整单

[离线预算与两日报告样例](examples/serp-budget.md)把关键词、地区、设备组、页深和天数逐项相乘。Google 通用搜索固定默认设备，最多两页。AI 概览、域名关键词、外链、网站流量另选。查了多少次搜索和一个站来了多少人，分别记录。

## 装好以后这样说

> 帮我拆一下 notion.com：它的客户从哪来，大家在抱怨什么？国内也查一下。

> 这是我名单里的 80 个网站，每行加上月访问量和第一国家，顺序别动。

> 户外电源这几家，Jackery、EcoFlow、Bluetti，用户都在骂什么？我该先去问谁、问什么？

它会先报最多花多少，你同意了才跑，不会超。

## 跑出来是这样

2026-12-26 拆的 Notion，带小红书和抖音：18 次调用，$0.18316，60 秒。[直接看](examples/competitor-teardown/teardown-notion.com/report.md)，或下载[网页版](examples/competitor-teardown/teardown-notion.com/report.html)。下面五段是脚本取来排好的，最上面的结论是 AI 看完写的。

![Notion 报告的开头：结论，然后是流量](examples/img/notion-report.png)

同一天查的 12 家中文科技媒体，一共 $0.024，14 秒。[全表在这](examples/bulk-website-traffic/chinese-tech-media/sites.md)，前五行：

| 网站 | 月访问量 | 三个月 | 主要国家和地区 | 自然搜索 | 直接访问 | AI 带来的 |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| sspai.com | 195 万 | +3% | CN 85.4%、US 7.7%、HK 2.8% | 21.4% | 64.1% | 0.1% |
| 36kr.com | 250 万 | -8% | CN 71.2%、US 12.5%、HK 4.7% | 37.1% | 44.5% | 0.5% |
| ithome.com | 838 万 | -13% | CN 91.3%、US 2.4%、TW 1.6% | 13.9% | 74.4% | 0.2% |
| juejin.cn | 336 万 | -11% | CN 86.8%、HK 4.5%、US 3.7% | 43.3% | 43.6% | 0.3% |
| v2ex.com | 729 万 | +28% | CN 69.8%、US 13.7%、HK 9.5% | 15.6% | 77.0% | 0.5% |

2026-12-26 读了三家户外电源的 133 条英文评价和帖子，取数花了 $0.0831。59 条归入 8 类，9 条跨两类，共 68 次归类。里面有 1 条自荐，单列，不计入下表的抱怨条数。[完整报告](examples/pain-point-finder/power-stations/report.md)和[归类明细与出处](examples/pain-point-finder/power-stations/evidence.csv)里，提到最多的是这三类。

| 痛点 | 几条说到（共读 133 条） | 哪些产品（占它读到的） | 抱怨有多扎实 |
| --- | ---: | --- | --- |
| 机器出了故障，保修或换机遇阻 | 20 | Jackery 5/46，EcoFlow 7/47，Bluetti 8/40 | 反复出现 |
| 下单后迟迟不发货，或交期一再推迟 | 18 | Jackery 8/46，EcoFlow 4/47，Bluetti 6/40 | 反复出现 |
| 订单难取消，或货款迟迟拿不回来 | 8 | Jackery 2/46，EcoFlow 4/47，Bluetti 2/40 | 反复出现 |

申请撤单的 [T19](https://www.trustpilot.com/reviews/6b0dfba1c465242ce00839a8) 向发卡机构提出了争议。另一位遇到电池故障的买家 [R10](https://www.reddit.com/r/Jackery/comments/1uhcxk4/jackery_is_crap/) 说发卡机构已把钱退给自己。后者来自保修组，没算进撤单和追款的 8 条。[美国搜索数据](examples/pain-point-finder/power-stations/demand.csv)里，`ecoflow return policy` 月均约 170 次，搜的是特定品牌的政策。两个关于取消订单的搜索词都没有估值，不能按零算。

[分组文件](examples/pain-point-finder/power-stations/groups.json)里的编号只对应当天那批记录。重跑时先读新生成的 `pain-points/complaints.md`，按[说明](skills/pain-point-finder/SKILL.md)重新分组，再运行 `python3 skills/pain-point-finder/scripts/pain_points.py --lang zh --groups`。完整原文留在本地。另有[英文预约工具样例](examples/pain-point-finder/scheduling-tools/report.md)。

读和归类是你的 AI 做的；脚本负责取数、逐字核对引文、数数。上面的钱只是取数的，不含 AI。差评取的是英文的。

## 不用 AI，自己跑

```bash
git clone https://github.com/data-x-api/seo-research-skills && cd seo-research-skills
cp .env.example .env          # 把 Key 填进去

# 先看最多花多少：不花钱，没有 Key 也能看
python3 skills/competitor-teardown/scripts/teardown.py notion.com --brand Notion --cn Notion --lang zh --plan \
  --ask "best note taking app for teams" --versus "Obsidian,飞书,语雀"

# 去掉 --plan 就开始，跑完打开 teardown-notion.com/report.html
# 先快看一眼就加 --quick，约 $0.03，不含流量最多的页面和长词表
python3 skills/bulk-website-traffic/scripts/site_traffic.py --lang zh --file sites.csv

# 先把差评取回来；怎么读、怎么归类写在 SKILL.md 里，你自己或让 AI 来
python3 skills/pain-point-finder/scripts/pain_points.py --lang zh jackery.com EcoFlow=ecoflow.com Bluetti=bluettipower.com
```

Windows 上把 `python3` 换成 `py`，`cp` 换成 `copy`。中途断了，原样再跑一次就接着来，一天之内同一条不会扣两次。

`--cn` 后面写国内用户怎么叫它，会多查小红书和抖音各一页，多 $0.04。国内没人聊的牌子不用加。

## 在谷歌表格里用

[google-sheets/Code.gs](google-sheets/Code.gs) 能把流量写进你现成的表。

1. 打开表格，“扩展程序 > Apps 脚本”，把文件内容贴进去保存，刷新表格。
2. 菜单“网站流量 > 填 Key”。
3. 选中网址那几格，点“网站流量 > 查选中的网址”。

第一次跑，谷歌会提示“此应用未经验证”，因为脚本是你自己贴进去的。点“高级”，再点“前往”就行：只授权给你自己这份脚本，它也只碰当前这张表格。

结果写在右边十一列，和网址同一行；右边已经有内容就停下，不会盖掉。没取到的行写着原因，选同样的行再跑一次，只补这些。打开 Apps 脚本时报“Sorry, unable to open the file”，是浏览器同时登了几个谷歌账号，用无痕窗口只登一个再开。

## 这些数怎么看

- **访问量、国家、渠道**：对整个网站的估算，登录后的页面、客户建的页面都算在里面。小站估得粗。自己的网站以自己的统计后台为准。
- **美国自然搜索流量**：对其中一部分的估算，算法不同，不要拿来相减。
- **空着的格**是没查到，旁边写了原因，不会写成 0。
- **痛点**数的是读到的评价和帖子里有几条，来的地方本来就是抱怨的多。它不是客户里的占比，也证明不了有人愿意付钱。
- **AI 的回答**每次都会变，每个问题只问了一次。

更多：[网站流量接口](https://dataxapi.com/zh/apis/similarweb/?ref=gh-seo-research-skills) · [全部接口和价格](https://dataxapi.com/zh/pricing/?ref=gh-seo-research-skills) · MIT 许可
