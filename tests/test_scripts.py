"""Offline: python3 -m unittest discover tests. A stand-in on this computer answers in place of the service."""
import csv
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from collections import Counter
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

ROOT = Path(__file__).resolve().parent.parent
TRAFFIC = ROOT / "skills/bulk-website-traffic/scripts/site_traffic.py"
TEARDOWN = ROOT / "skills/competitor-teardown/scripts/teardown.py"
# The scripts have no switch for tests: their requests are turned to the stand-in before they start; to anywhere else, the run fails.
SWAP = """import os, runpy, sys, time, urllib.request as u
real, nap, clock = u.Request, time.sleep, time.monotonic
speed = float(os.environ["SPEED"])
def swapped(url, *rest, **more):
    if not url.startswith("https://api.dataxapi.com/v1/"):
        print("asked", url, flush=True); os._exit(99)
    return real(url.replace("https://api.dataxapi.com", os.environ["TEST_SERVICE"]), *rest, **more)
u.Request, time.sleep, time.monotonic = swapped, lambda seconds: nap(seconds / speed), lambda: clock() * speed
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")"""
SPEED = 100  # how much faster than life the scripts' clock runs
PRICES = {"similarweb.sites.metrics": "0.002", "ahrefs.domains.metrics": "0.0075", "semrush.domains.metrics": "0.008", "similarweb.sites.related": "0.002", "seo.domains.pages.list": "0.045", "seo.domains.ranked_keywords.list": "0.065",
          "google.domains.ads.list": "0.002", "meta.ads.search": "0.002", "reddit.posts.search": "0.002", "x.posts.search": "0.002", "youtube.videos.search": "0.001", "trustpilot.companies.reviews.list": "0.002",
          "chatgpt.answers.get": "0.00216", "google_search.ai_overviews.get": "0.00192"}


def site(domain, visits=1000):
    return {"domain": domain, "snapshot": "2026-11-01T00:00:00.000Z", "monthly_visits": visits, "gen_ai_share": 0.0004, "direct_share": 0.5, "organic_search_share": 0.4,
            "visits_history": [{"month": "2026-11", "visits": visits}, {"month": "2026-09", "visits": visits / 2}, {"month": "2026-10", "visits": visits}],
            "top_countries": [{"country": "Taiwan", "code": "TW", "share": 0.3}]}


class Service(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, answer):
        super().__init__(("127.0.0.1", 0), Handler)
        self.answer, self.asked, self.lock = answer, [], threading.Lock()
        self.balance, self.rate, self.takes, self.flying, self.times, self.refused = "5", {"per_minute": 6000, "concurrent": 20}, 0, 0, [], 0
        threading.Thread(target=self.serve_forever, daemon=True).start()


    def admits(self, path):
        """The account's limits, held as the service holds them: requests in a minute, and paid ones under way at once."""
        with self.lock:
            now = time.monotonic()
            self.times = [at for at in self.times if now - at < 60 / SPEED] + [now]
            if len(self.times) > self.rate["per_minute"] or (paid(path) and self.flying >= self.rate["concurrent"]):
                self.refused += 1
                return False
            self.flying += paid(path)
            return True


def paid(path):
    return path not in ("account", "calls") and not path.startswith(("jobs", "calls/"))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        self.do_GET()

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path.replace("/v1/", "", 1)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        one = {"path": path, "params": json.loads(body) if body else dict(parse_qsl(url.query)), "token": self.headers.get("Idempotency-Key"), "key": self.headers.get("Authorization"), "source": self.headers.get("X-Source")}
        if path.startswith("catalog/capabilities/"):
            got = {"code": "ok", "data": {"capability": {"pricing": {"max_charge": PRICES.get(path.split("/")[-1], "0.01")}}}}
        elif not self.server.admits(path):
            got = {"code": "rate_limited", "message": "Too many requests.", "charged": False, "retry": "wait", "retry_after_seconds": 2}
        elif path == "account":
            got = {"code": "ok", "data": {"balance": self.server.balance, "rate": self.server.rate}}
        else:
            time.sleep(self.server.takes)
            with self.server.lock:
                self.server.asked.append(one)
                got = self.server.answer(one, self.server.asked)
        if paid(path) and not path.startswith("catalog/") and (got or {}).get("message") != "Too many requests.":
            with self.server.lock:
                self.server.flying -= 1
        if got is None:
            return self.connection.close()
        self.send_response(302 if "location" in got else 200)
        if "location" in got:
            self.send_header("Location", got["location"])
        self.end_headers()
        self.wfile.write(json.dumps(got).encode())


TODAY = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ok(data, cost="0.002", **meta):
    return {"code": "ok", "data": data, "meta": {"billing": {"amount": cost}, "fetched_at": "2026-12-26T10:00:00.000Z", **meta}}


def traffic(one, _):
    return ok({"item": site(one["params"]["domain"])})


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.work = Path(folder.name)

    def service(self, answer=traffic):
        service = Service(answer)
        self.addCleanup(service.server_close)
        self.addCleanup(service.shutdown)
        return service

    def run_script(self, script, *args, service, key="secret"):
        env = {"PATH": os.environ["PATH"], "HOME": str(self.work), "no_proxy": "*", "PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8", "LANG": "en_US.UTF-8",
               "TEST_SERVICE": f"http://127.0.0.1:{service.server_port}", "SPEED": str(SPEED), **({"DATAXAPI_API_KEY": key} if key else {})}
        got = subprocess.run([sys.executable, "-c", SWAP, str(script), *args], cwd=self.work, env=env, capture_output=True, text=True, encoding="utf-8", timeout=60)
        said = got.stdout + got.stderr
        self.assertNotEqual(got.returncode, 99, said)
        self.assertNotIn("Traceback", said)
        self.assertNotIn("secret", said)
        return got.returncode, said

    def rows(self, name="site-traffic/sites.csv"):
        with (self.work / name).open(encoding="utf-8-sig", newline="") as file:
            return list(csv.DictReader(file))


class Scripts(Base):
    def test_every_skill_carries_the_same_client(self):
        for copy in ROOT.glob("skills/*/scripts/dataxapi_client.py"):
            self.assertEqual(copy.read_bytes(), (ROOT / "_common/dataxapi_client.py").read_bytes(), copy)

    def test_order_kept_doubles_asked_once_and_reasons_given(self):
        def answer(one, _):
            return {"code": "not_found", "message": "none", "charged": True, "amount": "0.002", "retry": "no"} if one["params"]["domain"] == "nowhere.com" else traffic(one, _)
        service = self.service(answer)
        (self.work / "list.csv").write_text("name,site\nB,https://www.b.com/x?y=1\nA,a.com\nN,nowhere.com\nQ,not a site\nB2,b.com\n", "utf-8")
        code, said = self.run_script(TRAFFIC, "--file", "list.csv", service=service)
        self.assertEqual(code, 0, said)
        rows = self.rows()
        self.assertEqual([r["domain"] for r in rows], ["b.com", "a.com", "nowhere.com", "", "b.com"])
        self.assertEqual(rows[0]["change_over_3_months"], "+100%")
        self.assertEqual((rows[2]["monthly_visits"], rows[3]["monthly_visits"]), ("", ""))
        self.assertIn("no traffic figures", rows[2]["missing_because"])
        self.assertIn("not a website", rows[3]["missing_because"])
        self.assertEqual(Counter(x["params"]["domain"] for x in service.asked), {"a.com": 1, "b.com": 1, "nowhere.com": 1})
        self.assertIn("charged $0.006", said)
        self.assertEqual({x["source"] for x in service.asked}, {"skill.bulk-website-traffic"})

    def test_quote_and_no_key_cost_nothing(self):
        service = self.service()
        for args in (["--plan"], []):
            code, said = self.run_script(TRAFFIC, "a.com", "b.com", "--with", "authority,us-search", *args, service=service, key=None)
            self.assertEqual(code, 0 if args else 1)
            self.assertIn("$0.035", said)
        self.assertIn("signin/?button=skill.bulk-website-traffic", said)
        code, said = self.run_script(TEARDOWN, "a.com", "--cn", "甲", "--ask", "best a", "--plan", service=service, key=None)
        self.assertEqual(code, 0, said)
        self.assertEqual(service.asked, [])
        self.assertEqual(list(self.work.iterdir()), [])

    def test_limit_stops_before_it_is_passed(self):
        service = self.service()
        code, said = self.run_script(TRAFFIC, "a.com", "b.com", "c.com", "--max-spend", "0.005", service=service)
        self.assertEqual((code, service.asked), (1, []))
        self.assertIn("--max-spend 0.01", said)

    def test_failed_ones_are_asked_again_alone_under_the_same_number(self):
        down = [True]
        service = self.service(lambda one, asked: None if down[0] and one["params"]["domain"] == "b.com" else traffic(one, asked))
        code, said = self.run_script(TRAFFIC, "a.com", "b.com", "c.com", service=service)
        self.assertEqual(code, 1, said)
        self.assertEqual([bool(r["monthly_visits"]) for r in self.rows()], [True, False, True])
        first = {x["token"] for x in service.asked if x["params"]["domain"] == "b.com"}
        self.assertEqual(len(first), 1)
        down[0], before = False, len(service.asked)
        code, said = self.run_script(TRAFFIC, "a.com", "b.com", "c.com", service=service)
        self.assertEqual(code, 0, said)
        self.assertEqual([(x["params"]["domain"], x["token"]) for x in service.asked[before:]], [("b.com", first.pop())])
        self.assertTrue(all(r["monthly_visits"] for r in self.rows()))

    def test_busy_is_waited_out_and_an_empty_balance_stops_the_run(self):
        busy = {"code": "rate_limited", "message": "slow down", "charged": False, "retry": "wait", "retry_after_seconds": 1}
        service = self.service(lambda one, asked: busy if len(asked) <= 3 else traffic(one, asked))
        code, said = self.run_script(TRAFFIC, "a.com", service=service)
        self.assertEqual(code, 0, said)
        service = self.service(lambda *_: {"code": "insufficient_balance", "message": "Balance is empty.", "charged": False, "retry": "after_fix", "top_up_url": "https://dataxapi.com/top"})
        code, said = self.run_script(TRAFFIC, *[f"s{n}.com" for n in range(40)], "--out", "other", service=service)
        self.assertEqual(code, 1)
        self.assertIn("Balance is empty. https://dataxapi.com/top", said)
        self.assertLess(len(service.asked), 20)

    def test_the_key_never_follows_a_redirect(self):
        other = self.service()
        service = self.service(lambda *_: {"location": f"http://127.0.0.1:{other.server_port}/v1/x"})
        self.run_script(TRAFFIC, "a.com", service=service)
        self.assertTrue(service.asked)
        self.assertEqual(other.asked, [])

    def test_teardown_parts_own_ads_from_others_and_reads_answers_in_order(self):
        ad = lambda n, name, landing: {"id": str(n), "url": f"https://ads/{n}", "format": "text", "text": f"Ad {n} <b>", "landing_url": landing, "advertiser": {"name": name}, "first_shown_at": "2026-10-01T00:00:00Z", "last_shown_at": TODAY}
        text = "- Remove backgrounds with **Rival**, then [Acme](https://acme.com/remove).\n\n\n\nCleaner? Try Acme."
        down = [True]

        def answer(one, _):
            path, params = one["path"], one["params"]
            if path == "jobs/quote":
                return {"code": "ok", "data": {"total_max_charge": "0.0019", "quote_ref": "q", "submit": {"path": "/v1/jobs"}}}
            if path == "jobs":
                return {"code": "ok", "data": {"job_id": "j"}} if one["token"] else {"code": "not_found"}
            if path == "jobs/j":
                return {"code": "ok", "data": {"status": "completed", "items": [{"status": "delivered", "charged": "0.0019", "request_id": "r"}]}}
            if path == "calls/r/result":
                return ok({"item": {"status": "answered", "text": text, "sources": [{"url": "https://www.acme.com/x", "title": "X", "usage": "cited"}]}})
            if path == "similarweb/sites/metrics":
                return ok({"item": site("acme.com")})
            if path == "similarweb/sites/related":
                return ok({"items": [{"domain": "rival.io", "similarity": 0.6}, {"domain": "remove.bg", "similarity": 0.5}, {"domain": "far.com", "similarity": 0.3}]})
            if path == "google/domains/ads/list":
                return ok({"items": [ad(1, "ACME, Inc", None), {**ad(9, "ACME, Inc", None), "last_shown_at": "2026-10-09T00:00:00Z"}, ad(2, "Jane Person", None), *(ad(n, "Big Shop", None) for n in (6, 7, 8))]})
            if path == "meta/ads/search":
                return ok({"items": [ad(3, "Acme", "https://apps.apple.com/x"), ad(4, "Acme Publishing", "https://acmepublishing.com"), ad(5, "Some Customer", "https://form.acme.com/1")]})
            if path == "x/posts/search":
                return ok({"items": [{"id": str(n), "url": f"https://x.com/{n}", "text": words, "published_at": when, "author": {"username": "someone"}} for n, (words, when) in enumerate([("Acme vs Rival", "2026-12-01T00:00:00Z"), ("Acme is nice. Me vs Monday", "2026-12-01T00:00:00Z"), ("Acme vs Old", "2020-01-01T00:00:00Z")])]})
            if path == "seo/domains/pages/list" and down[0]:
                return None
            return {"code": "not_found", "message": "none", "charged": False, "retry": "no"}

        service = self.service(answer)
        args = ["https://www.acme.com/pricing", "--brand", "Acme", "--ask", "best cleaner"]
        code, said = self.run_script(TEARDOWN, *args, service=service)
        self.assertEqual(code, 1, said)
        self.assertIn("seo.domains.pages.list", said)
        down[0], before = False, len(service.asked)
        code, said = self.run_script(TEARDOWN, *args, service=service)
        self.assertEqual(code, 0, said)
        self.assertEqual([x["path"] for x in service.asked[before:]], ["seo/domains/pages/list"])
        folder = self.work / "teardown-acme.com"
        (folder / "findings.md").write_text("**First** [seen](https://e.com)\n\n- <script>x</script>\n", "utf-8")
        code, said = self.run_script(TEARDOWN, "acme.com", "--render", service=service, key=None)
        self.assertEqual(code, 0, said)
        words, page = (folder / "report.md").read_text("utf-8"), (folder / "report.html").read_text("utf-8")
        self.assertIn("2 of them from advertisers with its name: ACME, Inc (2)", words)
        self.assertIn("3 ads found by its name, 1 of them its own", words)
        self.assertIn("are from Big Shop (3) and 1 other:", words)
        self.assertIn("or another company: 1 other.", words)
        self.assertIn("usually customers: 1 other.", words)
        for gone in ("Jane Person", "Some Customer", "https://ads/9)"):  # one person's name; an ad that has stopped
            self.assertNotIn(gone, words)
        self.assertIn("named, and its site is a source | rival.io, Acme |", words)
        self.assertNotIn("far.com", words)
        self.assertEqual([x in words for x in ("x.com/0)", "x.com/1)", "x.com/2)")], [True, False, False])
        self.assertLess(page.index("<b>First</b>"), page.index("1. How much traffic"))
        self.assertNotIn("<script>", page)
        self.assertNotIn("Ad 3 <b>", page)
        self.assertIn("?ref=report-competitor-teardown", page)
        self.assertEqual({x["source"] for x in service.asked}, {"skill.competitor-teardown"})


class NewAccount(Base):
    """A new account: two calls at once, sixty requests a minute. Nothing is lost to it."""

    def trial(self, answer=traffic, balance="5"):
        service = self.service(answer)
        service.rate, service.takes, service.balance = {"per_minute": 60, "concurrent": 2}, 3 / SPEED, balance
        return service

    def test_thirty_sites(self):
        service = self.trial()
        code, said = self.run_script(TRAFFIC, *[f"s{n}.com" for n in range(30)], service=service)
        self.assertEqual(code, 0, said)
        self.assertEqual(sum(bool(r["monthly_visits"]) for r in self.rows()), 30)
        self.assertEqual(len(service.asked), 30)

    def test_a_whole_teardown(self):
        def answer(one, _):
            path = one["path"]
            if path == "jobs/quote":
                return {"code": "ok", "data": {"total_max_charge": "0.0019", "quote_ref": "q", "submit": {"path": "/v1/jobs"}}}
            if path == "jobs":
                return {"code": "ok", "data": {"job_id": "j"}} if one["token"] else {"code": "not_found"}
            if path == "jobs/j":
                return {"code": "ok", "data": {"status": "completed", "items": [{"status": "delivered", "charged": "0.0019", "request_id": "r"}]}}
            if path == "calls/r/result":
                return ok({"item": {"status": "answered", "text": "Acme", "sources": []}})
            return ok({"item": site("acme.com"), "items": []})
        service = self.trial(answer)
        code, said = self.run_script(TEARDOWN, "acme.com", "--cn", "甲", *[x for n in range(5) for x in ("--ask", f"question {n}")], service=service)
        self.assertEqual(code, 0, said)
        self.assertNotIn("Not fetched", said)

    def test_a_crowded_account_is_waited_for(self):
        service = self.trial()  # another program on the same key takes one of its two places
        service.flying = 1
        code, said = self.run_script(TRAFFIC, *[f"s{n}.com" for n in range(12)], service=service)
        self.assertEqual(code, 0, said)
        self.assertGreater(service.refused, 0)

    def test_the_balance_is_read_first_and_the_quick_version_offered(self):
        service = self.trial(balance="0.10")
        code, said = self.run_script(TEARDOWN, "acme.com", "--ask", "best a", service=service)
        self.assertEqual((code, service.asked), (1, []))
        self.assertIn("The balance is $0.10: not enough for the whole report, enough for the quick one (at most $0.02908)", said)
        self.assertRegex(said, r"python3 .+teardown\.py'? acme\.com --ask 'best a' --quick")
        code, said = self.run_script(TRAFFIC, *[f"s{n}.com" for n in range(60)], service=service)
        self.assertEqual((code, service.asked), (1, []))
        self.assertIn("The balance is $0.10: enough for 50 sites at $0.002 each", said)

    def test_quick_leaves_out_the_two_dear_ones(self):
        overview = {"domain": "acme.com", "region": "US", "organic_traffic": 9, "top_keywords": [{"keyword": "anvil", "position": 1, "volume": 10, "traffic": 5, "url": "https://acme.com/anvil"}, {"keyword": "jane", "position": 1, "url": "https://acme.com/@jane"}]}
        service = self.trial(lambda one, _: ok({"item": overview}) if one["path"] == "semrush/domains/metrics" else traffic({"params": {"domain": "acme.com"}}, None) if one["path"] == "similarweb/sites/metrics" else ok({"items": []}))
        code, said = self.run_script(TEARDOWN, "acme.com", "--quick", service=service)
        self.assertEqual(code, 0, said)
        self.assertFalse({x["path"] for x in service.asked} & {"seo/domains/pages/list", "seo/domains/ranked_keywords/list"})
        words = (self.work / "teardown-acme.com/report.md").read_text("utf-8")
        self.assertIn("| anvil | 1 | 10 |", words)
        self.assertNotIn("@jane", words)


if __name__ == "__main__":
    unittest.main()
