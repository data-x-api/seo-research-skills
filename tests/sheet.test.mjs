// Offline: node --test tests/sheet.test.mjs The sheet and the service are stand-ins; the script is the one people paste.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const CODE = readFileSync(new URL("../google-sheets/Code.gs", import.meta.url), "utf8");
const item = (domain) => ({ domain, snapshot: "2026-11-01T00:00:00Z", monthly_visits: 1000.4, organic_search_share: 0.4, gen_ai_share: 0, visits_history: [{ month: "2026-11", visits: 1000 }, { month: "2026-09", visits: 500 }, { month: "2026-10", visits: 700 }], top_countries: [{ code: "US", share: 0.3 }] });
const good = (domain) => ({ code: "ok", data: { item: item(domain) }, meta: { billing: { amount: "0.002" } } });

function sheet(cells, answer, { locale = "en_US", rate = { per_minute: 300, concurrent: 10 } } = {}) {
  const grid = cells.map((row) => [...row]);
  const at = (r, c) => String(grid[r - 1]?.[c - 1] ?? "").replace(/^'/, "");
  const store = (start = {}) => { const all = { ...start }; return { all, getProperty: (k) => all[k] ?? null, setProperty: (k, v) => (all[k] = v), deleteProperty: (k) => delete all[k] }; };
  const [user, document, alerts, asked] = [store({ DATAXAPI_API_KEY: "secret" }), store(), [], []];
  const page = {
    getLastRow: () => grid.length,
    getRange: (r, c, rows = 1, columns = 1) => ({
      getSheet: () => page, getRow: () => r, getColumn: () => c, getNumRows: () => rows, getNumColumns: () => columns, setNumberFormat() {},
      getDisplayValues: () => Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => at(r + i, c + j))),
      setValues: (values) => values.forEach((row, i) => row.forEach((value, j) => { while (grid.length < r + i) grid.push([]); grid[r + i - 1][c + j - 1] = value; })),
    }),
  };
  let ids = 0;
  const reply = (body) => ({ getContentText: () => JSON.stringify(body) });
  const state = { grid, alerts, asked, document, selected: page.getRange(1, 1), agree: true, batches: [] };
  let now = Date.UTC(2026, 11, 27);
  class Clock extends Date { static now() { return now; } }
  const world = vm.createContext({
    Date: Clock,
    Session: { getActiveUserLocale: () => locale, getScriptTimeZone: () => "UTC" },
    PropertiesService: { getUserProperties: () => user, getDocumentProperties: () => document },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { getUuid: () => `id-${++ids}`, formatDate: () => "2026-12-26", sleep: (ms) => { now += ms; } },
    SpreadsheetApp: { getActiveRange: () => state.selected, flush() {}, getUi: () => ({ Button: { OK: "ok" }, ButtonSet: { OK_CANCEL: 1 }, alert: (text) => (alerts.push(text), state.agree ? "ok" : "no") }) },
    UrlFetchApp: {
      fetch: (url) => (assert.match(url, /^https:\/\/api\.dataxapi\.com\/v1\/(catalog\/|account$)/), url.endsWith("/account") ? reply({ data: { rate } }) : reply({ data: { capability: { pricing: { max_charge: "0.002" } } } })),
      fetchAll: (all) => (state.batches.push([now, all.length]), all).map((one) => {
        assert.match(one.url, /^https:\/\/api\.dataxapi\.com\/v1\/similarweb\/sites\/metrics\?domain=/);
        assert.equal(one.followRedirects, false);
        const domain = decodeURIComponent(one.url.split("domain=")[1]);
        asked.push({ domain, token: one.headers["Idempotency-Key"] });
        return reply(answer(domain, asked));
      }),
    },
  });
  vm.runInContext(CODE, world);
  state.fill = (row, column, rows) => { state.selected = page.getRange(row, column, rows); vm.runInContext("fillSelected()", world); };
  return state;
}

test("writes each result on its own row, and asks again for the failed rows alone under the same number", () => {
  let down = true;
  const s = sheet([["Name", "Website"], ["B", "https://www.b.com/x"], ["", ""], ["X", "oops"], ["A", "a.com"], ["N", "none.com"], ["B2", "b.com"]],
    (domain) => (domain === "none.com" ? { code: "not_found", charged: true, amount: "0.002" } : domain === "a.com" && down ? { code: "no_answer", retry: "same_key" } : good(domain)));
  s.fill(1, 2, 7);
  assert.equal(s.grid[0][2], "Visits a month");
  assert.deepEqual([1, 3, 4, 5, 6].map((n) => String(s.grid[n][12]).slice(0, 8)), ["OK", "Not a we", "Not back", "No figur", "OK"]);
  assert.equal(s.grid[1][2], 1000);
  assert.equal(s.grid[1][4], 1);
  assert.equal(s.grid[1][7], 0.4);
  assert.equal(s.grid[1][8], ""); // not given: left empty
  assert.equal(s.grid[1][10], 0); // known to be none
  assert.equal(s.grid[2].filter(Boolean).length, 0);
  assert.equal(s.asked.filter((x) => x.domain === "b.com").length, 1);
  assert.match(s.alerts[0], /3 websites, at most \$0\.006/);
  assert.match(s.alerts.at(-1), /Charged \$0\.0040\. 1 rows did not come back/);
  const [before, token] = [s.asked.length, s.asked.find((x) => x.domain === "a.com").token];
  down = false;
  s.fill(1, 2, 7);
  assert.deepEqual(s.asked.slice(before), [{ domain: "a.com", token }]);
  assert.equal(s.grid[4][12], "OK");
  assert.deepEqual(s.document.all, {});
  s.fill(1, 2, 7);
  assert.match(s.alerts.at(-1), /already has its result/);
  assert.equal(s.asked.length, before + 1);
});

test("nothing is written over, and nothing is asked without a yes", () => {
  const s = sheet([["a.com", "my note"]], good);
  s.fill(1, 1, 1);
  assert.deepEqual([s.grid, s.asked], [[["a.com", "my note"]], []]);
  assert.match(s.alerts[0], /Nothing was changed/);
  const t = sheet([["a.com"]], good);
  t.agree = false;
  t.fill(1, 1, 1);
  assert.deepEqual([t.grid, t.asked], [[["a.com"]], []]);
});

test("a wrong key stops at once, in Chinese for a Chinese account", () => {
  const s = sheet(Array.from({ length: 30 }, (_, n) => [`s${n}.com`]), () => ({ code: "unauthorized", message: "Bad key.", message_zh: "Key 不对。", charged: false, retry: "after_fix" }), { locale: "zh_CN" });
  s.fill(1, 1, 30);
  assert.equal(s.asked.length, 8);
  assert.match(s.alerts.at(-1), /^Key 不对。\n实际扣了 \$0\.0000。/);
});

test("reads an address as the Python script does", () => {
  const world = vm.createContext({});
  vm.runInContext(CODE, world);
  for (const [text, domain] of [["https://www.Example.com/a?b", "example.com"], ["www.com", "www.com"], ["shop.example.co.uk.", "shop.example.co.uk"], ["看 https://a.com/x，很好", "a.com"], ["hello", null], ["1.2.3.4", null]])
    assert.equal(vm.runInContext(`readSite(${JSON.stringify(text)})`, world), domain, text);
});

test("a new account, two at once and sixty a minute: fifty sites all come back, each asked once", () => {
  const s = sheet(Array.from({ length: 50 }, (_, n) => [`s${n}.com`]), good, { rate: { per_minute: 60, concurrent: 2 } });
  s.fill(1, 1, 50);
  assert.ok(s.grid.every((row) => row[11] === "OK"));
  assert.equal(s.asked.length, 50);
  for (const [i, [at, size]] of s.batches.entries()) assert.ok(size <= 2 && (i === 0 || at - s.batches[i - 1][0] >= 2_000), `batch ${i}`);
});

test("told to wait again and again, it waits by the clock; one that keeps failing is given up and said", () => {
  const s = sheet([["busy.com"], ["down.com"]], (domain, asked) => (domain === "down.com" ? { code: "no_answer", retry: "same_key" } : asked.filter((x) => x.domain === domain).length < 9 ? { code: "rate_limited", charged: false, retry: "wait", retry_after_seconds: 2 } : good(domain)));
  s.fill(1, 1, 2);
  assert.equal(s.grid[0][11], "OK");
  assert.match(s.grid[1][11], /^Not back yet/);
  assert.equal(s.asked.filter((x) => x.domain === "down.com").length, 3);
});

test("it asks Google for this one sheet, not for all of them", () => assert.match(CODE, /^\/\*\* @OnlyCurrentDoc \*\/\n/));
