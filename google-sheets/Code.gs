/** @OnlyCurrentDoc */
/**
 * Website traffic for a list of sites, written into the same rows of a Google Sheet.
 *
 * 中文界面：“扩展程序 > Apps 脚本”，贴进去保存，刷新表格，会多出“网站流量”菜单。
 *
 * Extensions > Apps Script, paste this file, save, reload the sheet: a "Website traffic" menu appears.
 * Select the cells that hold the websites (up to 100), then Website traffic > Fill in the selected websites.
 * The results go into the eleven columns to the right. Run it again on the same rows and only those still missing
 * are asked for. To read a row afresh, clear its results first.
 *
 * "Sorry, unable to open the file" when opening Apps Script means several Google accounts are signed in: open the sheet in
 * a private window with one account. 报这个错是浏览器同时登了几个谷歌账号：用无痕窗口只登一个再开。
 *
 * Your key is kept in your own Google account's settings for this script, not in the sheet, and goes to
 * api.dataxapi.com only.
 */

const API = 'https://api.dataxapi.com/v1/';
const SOURCE = 'gh-seo-research-skills';
const MOST = 100;
const AT_ONCE = 8; // at most, where the account may ask for as many
const STOP_AFTER = 4.5 * 60 * 1000; // Google ends a script at six minutes
const HEAD = ['Visits a month', 'Data month', 'Change over 3 months', 'Top country', 'Its share', 'Organic search', 'Direct', 'Referrals', 'From AI assistants', 'Read on', 'Status'];
const HEAD_ZH = ['月访问量', '数据月份', '三个月变化', '第一国家', '占比', '自然搜索', '直接访问', '外链跳转', 'AI 带来的', '取数日期', '状态'];
const DONE = /^(OK|好了|No figures|没查到|Not a website|不是网址)/; // asking again would bring the same

const zh = () => /^zh/i.test(Session.getActiveUserLocale() || '');
const say = (en, chinese) => (zh() ? chinese : en);

function onOpen() {
  SpreadsheetApp.getUi().createMenu(say('Website traffic', '网站流量'))
    .addItem(say('Fill in the selected websites', '查选中的网址'), 'fillSelected')
    .addItem(say('Set the API key', '填 Key'), 'setKey')
    .addToUi();
}

function setKey() {
  const ui = SpreadsheetApp.getUi();
  const got = ui.prompt(say('Your DataXAPI key', '你的 DataXAPI Key'), say(`Get one (free trial, no card): https://dataxapi.com/signin/?button=${SOURCE}`, `没有就去领一把（免费试用，不用绑卡）：https://dataxapi.com/zh/signin/?button=${SOURCE}`), ui.ButtonSet.OK_CANCEL);
  const key = got.getResponseText().trim();
  if (got.getSelectedButton() === ui.Button.OK && key) PropertiesService.getUserProperties().setProperty('DATAXAPI_API_KEY', key);
}

/** A domain, or any address on a site: its domain without www. null: not one. */
function readSite(text) {
  const plain = String(text).replace(/[\u200b-\u200d\u2060\ufeff]/g, '').trim().replace(/^["'<>]+|["'<>]+$/g, '');
  const link = plain.match(/https?:\/\/[^\s"'<>，。、；]+/i);
  const host = (link ? link[0] : plain).replace(/^https?:\/\//i, '').split(/[/?#:]/)[0].replace(/\.+$/, '').toLowerCase().replace(/^www\.(?=[^.]+\.)/, '');
  return host.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ? host : null;
}

/** The cells right of one website, from one answer. A figure that is not known stays empty; the status says why. */
function cells(reply, today) {
  const empty = Array(HEAD.length - 1).fill('');
  const item = reply.code === 'ok' && reply.data && reply.data.item;
  if (item && item.monthly_visits) {
    const months = (item.visits_history || []).filter((m) => m.visits != null).sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-3);
    const top = (item.top_countries || [])[0] || {};
    const known = (x) => (x == null ? '' : x);
    return [Math.round(item.monthly_visits), "'" + String(item.snapshot || '').slice(0, 7), months.length === 3 && months[0].visits > 0 ? months[2].visits / months[0].visits - 1 : '',
      top.code || '', known(top.share), known(item.organic_search_share), known(item.direct_share), known(item.referral_share), known(item.gen_ai_share), today, say('OK', '好了')];
  }
  if (reply.code === 'ok' || reply.code === 'not_found') return [...empty, say('No figures: very few visits, very new, or a typo', '没查到：访问很少、刚上线，或网址写错了')];
  return [...empty, say('Not back yet: ', '没取到：') + (say(reply.message, reply.message_zh) || say('no answer; run it again', '没有回答，再跑一次'))];
}

/** A free question: a price, or what the account may do. */
function ask(path, key) {
  try {
    return JSON.parse(UrlFetchApp.fetch(API + path, { muteHttpExceptions: true, followRedirects: false, headers: Object.assign({ 'X-Source': SOURCE }, key ? { Authorization: 'Bearer ' + key } : {}) }).getContentText());
  } catch (error) {
    return {};
  }
}

function fillSelected() {
  const ui = SpreadsheetApp.getUi();
  const key = PropertiesService.getUserProperties().getProperty('DATAXAPI_API_KEY');
  if (!key) return setKey();
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) return ui.alert(say('It is already running in this sheet.', '这张表里已经有一次在跑了。'));
  try {
    const range = SpreadsheetApp.getActiveRange();
    const sheet = range.getSheet(), first = range.getRow(), column = range.getColumn();
    if (range.getNumColumns() !== 1) return ui.alert(say('Select one column: the one with the websites.', '只选网址那一列。'));
    const count = Math.min(range.getNumRows(), sheet.getLastRow() - first + 1);
    if (count < 1) return ui.alert(say('The selected cells are empty.', '选中的格子是空的。'));
    const given = sheet.getRange(first, column, count, 1).getDisplayValues().map((row) => row[0]);
    const right = sheet.getRange(first, column + 1, count, HEAD.length).getDisplayValues();
    const ours = (row) => /^(OK|好了|No figures|没查到|Not a website|不是网址|Not back yet|没取到)/.test(row[HEAD.length - 1]);
    const heads = [HEAD, HEAD_ZH].some((head) => right[0].join() === head.join());

    const rows = [];
    for (let n = 0; n < count; n++) {
      const text = given[n].trim();
      if (!text || (n === 0 && (heads || (count > 1 && !readSite(text) && readSite(given[1]))))) continue; // an empty cell, or the head row
      if (ours(right[n]) && DONE.test(right[n][HEAD.length - 1])) continue;
      if (!ours(right[n]) && right[n].some(Boolean)) return ui.alert(say(`Row ${first + n} already has something in the ${HEAD.length} columns to the right. Nothing was changed; insert empty columns first.`, `第 ${first + n} 行右边 ${HEAD.length} 列里已经有内容，什么都没动。先插入空列再跑。`));
      rows.push({ row: first + n, domain: readSite(text) });
    }
    if (!rows.length) return ui.alert(say('Every selected row already has its result. Clear a result to read it afresh.', '选中的行都已经有结果了。要重新查，先清空那一行的结果。'));

    const places = {}; // one site on several rows is asked for once
    for (const { row, domain } of rows) if (domain) (places[domain] = places[domain] || []).push(row);
    const domains = Object.keys(places);
    if (domains.length > MOST) return ui.alert(say(`${domains.length} websites; select at most ${MOST} at a time.`, `有 ${domains.length} 个网站，一次最多选 ${MOST} 个。`));
    const write = (row, values) => sheet.getRange(row, column + 1, 1, HEAD.length).setValues([values]);
    for (const { row, domain } of rows) if (!domain) write(row, [...Array(HEAD.length - 1).fill(''), say('Not a website address', '不是网址')]);
    if (!domains.length) return ui.alert(say('None of the selected cells is a website address.', '选中的格子里没有网址。'));

    const priced = ask('catalog/capabilities/similarweb.sites.metrics');
    if (!priced.data) return ui.alert(say("Today's price could not be read. Try again shortly.", '读不到今天的价格，过一会儿再试。'));
    const price = priced.data.capability.pricing.max_charge;
    const most = '$' + (Number(price) * domains.length).toFixed(3);
    if (ui.alert(say(`${domains.length} websites, at most ${most} ($${price} each). Go on?`, `${domains.length} 个网站，最多 ${most}（每个 $${price}）。开始吗？`), ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;

    const titled = !readSite(given[0]) && given[0].trim() && !rows.some(({ row }) => row === first); // the selection begins with its own head row
    if (titled && !heads && !right[0].some(Boolean)) sheet.getRange(first, column + 1, 1, HEAD.length).setValues([say(HEAD, HEAD_ZH)]);
    else if (!titled && first > 1 && !sheet.getRange(first - 1, column + 1, 1, HEAD.length).getDisplayValues()[0].some(Boolean)) sheet.getRange(first - 1, column + 1, 1, HEAD.length).setValues([say(HEAD, HEAD_ZH)]);
    for (const [offset, format] of [[1, '#,##0'], [3, '+0%;-0%;0%'], [5, '0.0%'], [6, '0.0%'], [7, '0.0%'], [8, '0.0%'], [9, '0.0%']]) sheet.getRange(first, column + offset, count, 1).setNumberFormat(format);

    const memory = PropertiesService.getDocumentProperties(); // the number of each request under way: sent again under it, it is not charged twice
    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    const began = Date.now();
    // How many calls the account may have under way, and how many a minute: a new account has two and sixty.
    const rate = ((ask('account', key).data || {}).rate) || {};
    const lanes = Math.max(1, Math.min(AT_ONCE, Number(rate.concurrent) || 2));
    const apart = 60 * 1000 / Math.max(1, Number(rate.per_minute) || 60);
    const faults = {}; // answers that went wrong, not those told to wait: a site is given up after three
    let waiting = domains, spent = 0, stopped = '';
    while (waiting.length && !stopped) {
      const again = [];
      let pause = 0;
      for (let n = 0; n < waiting.length && !stopped; n += lanes) {
        if (Date.now() - began > STOP_AFTER) { stopped = say('Google stops a script after six minutes. Run it again for the rest.', '谷歌限制脚本最多跑六分钟，剩下的再跑一次。'); break; }
        const batch = waiting.slice(n, n + lanes);
        const sent = Date.now();
        const tokens = batch.map((domain) => {
          const [token, at] = (memory.getProperty('ask ' + domain) || '').split(' ');
          if (token && Date.now() - Number(at) < 23 * 3600 * 1000) return token;
          const fresh = Utilities.getUuid();
          memory.setProperty('ask ' + domain, fresh + ' ' + Date.now());
          return fresh;
        });
        let replies;
        try {
          replies = UrlFetchApp.fetchAll(batch.map((domain, i) => ({
            url: API + 'similarweb/sites/metrics?domain=' + encodeURIComponent(domain), muteHttpExceptions: true, followRedirects: false,
            headers: { Authorization: 'Bearer ' + key, 'Idempotency-Key': tokens[i], 'X-Max-Price': price, 'X-Source': SOURCE },
          }))).map((reply) => { try { return JSON.parse(reply.getContentText()); } catch (error) { return { code: 'no_answer', retry: 'same_key' }; } });
        } catch (error) { // one broken line fails the whole batch: all of it is asked for again under the same numbers
          replies = batch.map(() => ({ code: 'no_answer', retry: 'same_key' }));
        }
        replies.forEach((reply, i) => {
          for (const row of places[batch[i]]) write(row, cells(reply, today));
          if (reply.code === 'ok' || reply.code === 'not_found' || (reply.charged === false && reply.retry !== 'same_key')) memory.deleteProperty('ask ' + batch[i]);
          if (reply.code === 'ok') spent += Number(((reply.meta || {}).billing || {}).amount || 0);
          else if (reply.charged) spent += Number(reply.amount || 0);
          if (/^(unauthorized|forbidden|insufficient_balance|account_suspended|key_\w+|run_budget_exceeded|max_price_exceeded)$/.test(reply.code)) stopped = say(reply.message, reply.message_zh) + (reply.top_up_url ? ' ' + reply.top_up_url : '');
          else if (reply.code !== 'ok' && reply.code !== 'not_found' && !['no', 'after_fix'].includes(reply.retry)) {
            const busy = reply.code === 'rate_limited' || reply.code === 'overloaded';
            faults[batch[i]] = (faults[batch[i]] || 0) + (busy ? 0 : 1);
            if (faults[batch[i]] < 3) { again.push(batch[i]); pause = Math.max(pause, Number(reply.retry_after_seconds) || 3); }
          }
        });
        SpreadsheetApp.flush();
        const early = batch.length * apart - (Date.now() - sent); // no faster than the account allows
        if (early > 0 && (n + lanes < waiting.length || again.length)) Utilities.sleep(early);
      }
      waiting = again;
      if (waiting.length && !stopped) Utilities.sleep(Math.min(pause, 30) * 1000);
    }
    const left = sheet.getRange(first, column + HEAD.length, count, 1).getDisplayValues().filter(([status]) => /^(Not back yet|没取到)/.test(status)).length;
    ui.alert((stopped ? stopped + '\n' : '') + say(`Charged $${spent.toFixed(4)}.`, `实际扣了 $${spent.toFixed(4)}。`) + (left ? say(` ${left} rows did not come back: select the same rows and run it again for those alone.`, `有 ${left} 行没取到：选同样的行再跑一次，只补这些。`) : ''));
  } finally {
    lock.releaseLock();
  }
}
