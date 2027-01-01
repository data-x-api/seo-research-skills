# How does a competitor get its customers? SEO and traffic research skills for AI agents

**[中文说明](README.zh-CN.md)**

Skills for Claude Code, Codex, Cursor and other agents, each with a plain Python script you can also run yourself:

| Skill | You give | You get | Costs |
|---|---|---|---|
| [competitor-teardown](skills/competitor-teardown/SKILL.md) | one competitor's website | one page: where its visitors come from, the words and pages that bring them, the ads it runs, what people praise and complain about, whether AI assistants recommend it | about $0.15; `--quick` $0.03 |
| [bulk-website-traffic](skills/bulk-website-traffic/SKILL.md) | 1 to 100 websites | one row a site: visits, three-month trend, countries, channels, the share AI sends, and on request domain rating (DR) and US search traffic | $0.002 a site |
| [pain-point-finder](skills/pain-point-finder/SKILL.md) | 1 to 5 rival products | what their users say goes wrong, each quote checked against its source, what speaks against it, a guess to test for each, and what people type into Google | about $0.08 for three products |

Every figure and quote links to where it was read. Nothing to install beyond Python 3.9. The data comes from [DataXAPI](https://dataxapi.com/?ref=gh-seo-research-skills), paid per call; failed calls are not charged.

```bash
npx skills add data-x-api/seo-research-skills
```

[Get a key](https://dataxapi.com/signin/?button=gh-seo-research-skills): no card. The free trial covers three quick teardowns, or the traffic of 50 websites, or one pain-point report on three products.

## Then ask your agent

> Tear down typeform.com. How does it get customers, and what do they complain about?

> Here are 80 websites from my lead list. Add monthly traffic and top country to each row, and keep the order.

> What do users of Calendly, Acuity Scheduling and SavvyCal complain about, and what should I go and ask them?

It tells you the most it can cost, waits for your yes, and stays under that.

## What comes out

A teardown of Typeform, run on 2026-12-26: 16 calls, $0.14316, 50 seconds. [Read it](examples/competitor-teardown/teardown-typeform.com/report.md), or download [the page](examples/competitor-teardown/teardown-typeform.com/report.html). The script gathers the five sections; the findings on top were written by an AI agent from them.

![The top of the Typeform report: findings, then traffic](examples/img/typeform-report.png)

Twenty AI photo editors in one table, the same day: $0.35 with every extra, $0.04 for traffic alone. The first five of [the twenty](examples/bulk-website-traffic/ai-photo-sites/sites.md):

| Site | Visits a month | 3 months | Top countries | Search | Direct | From AI | DR | US organic |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| photoroom.com | 17.4M | -7% | IN 13.4%, RU 8.0%, ID 6.8% | 42.0% | 42.3% | 1.4% | 80 | 479.2K |
| pixelcut.ai | 9.0M | +2% | IN 19.0%, US 8.9%, ID 6.6% | 50.7% | 38.5% | 0.9% | 75 | 341.2K |
| remove.bg | 47.3M | -13% | IN 16.6%, ID 10.1%, US 10.0% | 56.7% | 35.8% | 0.6% | 84 | 1.8M |
| picsart.com | 15.4M | -3% | IN 22.6%, US 16.6%, PH 5.5% | 60.0% | 27.3% | 1.6% | 83 | 2.1M |
| fotor.com | 5.5M | -9% | RU 19.1%, US 13.6%, IN 4.9% | 58.7% | 31.2% | 0.7% | 82 | 344.8K |

On 2026-12-26 we read 125 posts and reviews about three scheduling tools. The data cost $0.084. We grouped 40 of them under seven pains. Three fit two groups each, giving 43 placements. Three posts promoted the writers’ own tools. We listed those separately and left them out of the complaint counts. See the [report](examples/pain-point-finder/scheduling-tools/report.md) and [sources by group](examples/pain-point-finder/scheduling-tools/evidence.csv). These three pains came up most often.

| Pain | Said in (of 125 read) | Products (of theirs read) | How solid |
| --- | ---: | --- | --- |
| Hard to get help when something breaks, even after reaching support | 13 | Calendly 8/55, Acuity Scheduling 5/51 | repeated |
| The useful parts sit behind the paid plan, or cost too much for a one-person business | 8 | Calendly 4/55, Acuity Scheduling 4/51 | repeated |
| Hard to cancel a subscription or stop paying for an unused service | 7 | Calendly 4/55, Acuity Scheduling 3/51 | repeated |

For the second pain, [US search estimates](examples/pain-point-finder/scheduling-tools/demand.csv) put `free appointment scheduling software` at 170 searches a month and `free calendly alternative` at 390. The second specifically asks for a replacement for Calendly. Neither tells you how many people would pay.

The IDs in [groups.json](examples/pain-point-finder/scheduling-tools/groups.json) belong to that day’s results. On a fresh run, read `pain-points/complaints.md`, [group the new records](skills/pain-point-finder/SKILL.md), then run `python3 skills/pain-point-finder/scripts/pain_points.py --groups`. Keep the full reviews local. See also the [portable power station example in Chinese](examples/pain-point-finder/power-stations/report.md).

Your agent reads and groups; the script fetches, refuses a quote that is not word for word, and counts. The cost is the data alone, not your agent's.

## Without an agent

```bash
git clone https://github.com/data-x-api/seo-research-skills && cd seo-research-skills
cp .env.example .env          # put your key in it

# the most it can cost: free, no key needed
python3 skills/competitor-teardown/scripts/teardown.py typeform.com --brand Typeform --plan \
  --ask "best form builder for customer surveys" --versus "Google Forms,Jotform,Tally"

# the same without --plan runs it; open teardown-typeform.com/report.html
# add --quick for a first look at about $0.03: without its pages and long word list
python3 skills/bulk-website-traffic/scripts/site_traffic.py --file sites.csv

# gathers the complaints; reading and grouping them is for you or your agent, as SKILL.md says
python3 skills/pain-point-finder/scripts/pain_points.py calendly.com "Acuity Scheduling=acuityscheduling.com" savvycal.com
```

On Windows, write `py` for `python3` and `copy` for `cp`. A stopped run goes on where it left off when you give the same command again, and nothing is paid for twice within a day.

Does the brand sell in China? `--cn <its Chinese name>` adds a page of Xiaohongshu and one of Douyin for $0.04. See [the one of Notion](examples/competitor-teardown/teardown-notion.com/report.md), in Chinese.

## In Google Sheets

[google-sheets/Code.gs](google-sheets/Code.gs) writes traffic into the rows of a sheet you already have.

1. In the sheet: Extensions > Apps Script. Paste the file, save, and reload the sheet.
2. Website traffic > Set the API key.
3. Select the cells with the websites, then Website traffic > Fill in the selected websites.

The first time, Google says it has not verified this app, because you pasted the script in yourself. Click Advanced, then Go to the project: you are giving your own copy access to this one sheet, and nobody else.

The results go into the eleven columns to the right, on the same rows. It stops if something is already there. Rows that did not come back say why; select the same rows again and only those are asked for. If Apps Script opens with "Sorry, unable to open the file", several Google accounts are signed in: open the sheet in a private window, signed in to one account only.

## What the figures are

- **Visits, countries, channels:** an estimate for a whole site, logged-in users and customers' pages included. Small sites are estimated roughly. For your own site, your own analytics are right.
- **US organic search:** an estimate of one part of that, by another method. Do not subtract one from the other.
- **An empty cell** means not known, with the reason beside it. It is never written as 0.
- **Pains** are counted in posts and reviews out of those read, where people go to complain. It is not a share of customers and does not show that anybody would pay.
- **An AI answer** changes from one asking to the next. Each question is asked once.

More: [website traffic API](https://dataxapi.com/apis/similarweb/?ref=gh-seo-research-skills) · [every endpoint and price](https://dataxapi.com/pricing/?ref=gh-seo-research-skills) · MIT licence
