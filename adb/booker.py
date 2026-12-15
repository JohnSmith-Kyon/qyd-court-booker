"""ADB booking runner. Never activates the final payment confirmation."""
from __future__ import annotations

import datetime as dt
import os
import re
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path

TZ = dt.timezone(dt.timedelta(hours=8))


@dataclass
class Config:
    adb: str = ""
    serial: str = ""
    venue: str = "三林体育中心室内综合馆"
    weekday: int = 6
    court: int = 11
    start: int = 12
    manual_date: str = ""
    ceiling: float = 60
    release_grace: float = 15
    swipe_seconds: float = 0.30

    def validate(self):
        if not Path(self.adb).is_file():
            raise ValueError("ADB executable not found")
        if not self.venue.strip() or not self.serial.strip():
            raise ValueError("Venue and device serial are required")
        if not 1 <= self.court <= 13 or not 7 <= self.start <= 21:
            raise ValueError("Court must be 1-13; start hour must be 7-21")
        if self.weekday not in range(-1, 7):
            raise ValueError("Invalid weekday")
        if not 1 <= self.ceiling <= 1000 or not 0 <= self.release_grace <= 60:
            raise ValueError("Invalid price ceiling or release grace")
        if not 0.1 <= self.swipe_seconds <= 0.5:
            raise ValueError("Swipe duration must be 0.1-0.5 seconds")
        if self.manual_date:
            dt.date.fromisoformat(self.manual_date)


@dataclass
class Node:
    text: str
    bounds: tuple

    @property
    def visible(self):
        x1, y1, x2, y2 = self.bounds
        return x2 > x1 and y2 > y1

    @property
    def center(self):
        a, b, c, d = self.bounds
        return ((a+c)//2, (b+d)//2)


class Page:
    def __init__(self, xml):
        root = ET.fromstring(xml)
        webviews = [n for n in root.iter('node') if n.get('class') == 'android.webkit.WebView']
        active = webviews[0] if webviews else root
        self.nodes = self.read_nodes(active)
        # Native overlays are outside all WebViews, so cached web pages cannot block a run.
        web_ids = {id(n) for w in webviews for n in w.iter()}
        self.native = [n.get('text', '') for n in root.iter('node') if id(n) not in web_ids]
        self.text = '\n'.join(n.text for n in self.nodes if n.visible)

    @staticmethod
    def read_nodes(root):
        out = []
        for n in root.iter('node'):
            text = n.get('text') or n.get('content-desc', '')
            bounds = tuple(map(int, re.findall(r'-?\d+', n.get('bounds', ''))))
            if text and len(bounds) == 4:
                out.append(Node(text, bounds))
        return out

    def exact(self, text):
        return next((n for n in self.nodes if n.visible and n.text == text), None)

    def contains(self, text):
        return text in self.text

    def dates(self, reference):
        result = {}
        for n in self.nodes:
            if re.fullmatch(r'\d{2}-\d{2}', n.text):
                month, day = map(int, n.text.split('-'))
                candidates = []
                for year in (reference.year-1, reference.year, reference.year+1):
                    try:
                        candidates.append(dt.date(year, month, day))
                    except ValueError:
                        pass
                date = min(candidates, key=lambda d: abs((d-reference).days))
                result[date] = n
        return result

    def blocked(self):
        text = self.text + '\n' + '\n'.join(self.native)
        return any(s in text for s in ('未支付', '未付款', '待支付', '去支付', '安全验证', '验证码', '操作频繁'))


def selected_ok(page, cfg):
    count = re.search(r'已选场次\s*[（(](\d+)[）)]', page.text)
    if not count or count.group(1) != '1':
        return False
    # Only inspect the selection summary after its heading, never grid headings.
    summary = page.text[count.end():]
    courts = re.findall(r'(?<!\d)(\d+)号场', summary)
    slots = re.findall(r'(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})', summary)
    return courts == [str(cfg.court)] and slots == [(f'{cfg.start}:00', f'{cfg.start+1}:00')]


def check_amount(page, ceiling):
    total = re.search(r'合计[：:]\s*[￥¥]\s*(\d+(?:\.\d+)?)', page.text)
    amounts = [float(total[1])] if total else [float(v) for v in re.findall(r'[￥¥]\s*(\d+(?:\.\d+)?)', page.text)]
    if not amounts or max(amounts) > ceiling:
        raise RuntimeError("Price missing or above configured ceiling")


def confirmation_ok(page, cfg, target):
    text = page.text
    return (cfg.venue in text and target.isoformat() in text and '羽毛球' in text
            and re.findall(r'(?<!\d)(\d+)号场', text) == [str(cfg.court)]
            and re.findall(r'(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})', text)
            == [(f'{cfg.start}:00', f'{cfg.start+1}:00')])


def payment_active(page):
    match = re.search(r'(\d+)分(\d+)秒', page.text)
    return bool(page.exact('确认支付') and match and int(match[1])*60+int(match[2]) > 1)


class Stopped(Exception):
    pass


class Runner:
    def __init__(self, cfg, stop, log, artifacts, device=None):
        self.cfg, self.stop, self.log = cfg, stop, log
        self.artifacts = Path(artifacts)
        self.d = device
        self.order_attempted = False

    def check(self):
        if self.stop.is_set():
            raise Stopped("Stopped by user")

    def connect(self):
        self.cfg.validate()
        if self.d is None:
            os.environ['ADBUTILS_ADB_PATH'] = self.cfg.adb
            import uiautomator2 as u2
            self.d = u2.connect(self.cfg.serial)
            self.d.settings['operation_delay'] = (0, 0)
        if tuple(self.d.window_size()) != (1200, 2670):
            raise RuntimeError("This calibrated profile requires portrait 1200 x 2670")
        self.log('Connected; calibrated display verified')

    def page(self):
        self.check()
        if self.d.app_current().get('package') != 'com.tencent.mm':
            raise RuntimeError("WeChat must remain in the foreground")
        page = Page(self.d.dump_hierarchy(compressed=False))
        if page.blocked():
            raise RuntimeError("Unpaid order, verification, or rate limit detected; resolve on phone")
        return page

    def tap(self, node):
        self.check()
        if not node or node.text == '确认支付':
            raise RuntimeError("Unsafe or missing tap target")
        self.d.click(*node.center)

    def swipe(self, x1, y1, x2, y2):
        self.check()
        self.d.swipe(x1, y1, x2, y2, duration=self.cfg.swipe_seconds)

    def wait(self, predicate, timeout=8):
        deadline = time.monotonic() + timeout
        while True:
            page = self.page()
            if predicate(page):
                return page
            if time.monotonic() >= deadline:
                raise RuntimeError("Page transition timed out; no order retry will be made")
            if self.stop.wait(0.08):
                self.check()

    def snapshot(self, name):
        if self.d:
            self.artifacts.mkdir(parents=True, exist_ok=True)
            self.d.screenshot().save(self.artifacts / (name + '.png'))

    def search_page(self):
        page = self.page()
        if not page.exact(self.cfg.venue) or not page.exact('全部') or not page.exact('场馆'):
            raise RuntimeError("Open the venue search results in 趣运动 before starting")
        return page

    def run(self, dry=True, scheduled=None):
        self.connect()
        search = self.search_page()
        if scheduled:
            self.log('Armed for ' + scheduled.isoformat() + '; keep phone awake on search results')
            rechecked = False
            while (remaining := (scheduled - dt.datetime.now(TZ)).total_seconds()) > 0:
                if remaining < 3 and not rechecked:
                    search = self.search_page()
                    rechecked = True
                    continue
                if self.stop.wait(min(remaining, 0.2)):
                    self.check()
            # Coordinates were checked before arming; no screenshot/dump at release instant.
        started = time.monotonic()
        reference = (scheduled or dt.datetime.now(TZ)).date()
        expected = dt.date.fromisoformat(self.cfg.manual_date) if self.cfg.manual_date else reference + dt.timedelta(days=6)
        if self.cfg.weekday != -1 and expected.weekday() != self.cfg.weekday:
            raise RuntimeError('Target date does not match expected weekday')
        deadline = time.monotonic() + self.cfg.release_grace
        while True:
            self.tap(search.exact(self.cfg.venue))
            page = self.wait(lambda p: p.exact('羽毛球') and bool(p.dates(reference)))
            self.tap(page.exact('羽毛球'))
            if self.stop.wait(0.12):
                self.check()
            # Fixed calibrated gesture. Includes the newest date without OCR.
            self.swipe(1069, 1816, 288, 1816)
            page = self.wait(lambda p: bool(p.dates(reference)))
            if expected not in page.dates(reference):
                self.swipe(1069, 1816, 288, 1816)
                page = self.page()
            dates = page.dates(reference)
            target = expected if self.cfg.manual_date else max(dates)
            if target == expected and target in dates:
                break
            if self.cfg.manual_date or time.monotonic() >= deadline:
                raise RuntimeError(f'Expected date {expected} is not released; latest is {max(dates)}')
            self.check()
            self.d.press('back')
            search = self.wait(lambda p: p.exact('全部') and p.exact(self.cfg.venue))
            if self.stop.wait(0.2):
                self.check()
        if not dates[target].visible:
            # Manual rehearsal dates can be to the left of the latest date.
            self.swipe(288, 1816, 1069, 1816)
            page = self.page()
        node = page.dates(reference).get(target)
        if not node or not node.visible:
            raise RuntimeError('Target date is not visible')
        self.tap(node)
        page = self.wait(lambda p: p.exact('1号场') and p.exact('7:00'))
        self.log(f'Grid loaded for {target}; {(time.monotonic()-started)*1000:.0f} ms')
        if re.search(r'已选场次', page.text):
            raise RuntimeError('Grid already has a selection; clear it before starting')
        # Known 13-court layout: batch swipes, one hierarchy read at the end.
        if self.cfg.court >= 10:
            for _ in range(3):
                self.swipe(1090, 1200, 250, 1200)
            page = self.page()
        for _ in range(6):
            court = page.exact(f'{self.cfg.court}号场')
            if court and court.bounds[2]-court.bounds[0] > 200:
                break
            self.swipe(1090, 1200, 350, 1200)
            page = self.page()
        else:
            raise RuntimeError('Court column unavailable')
        for _ in range(6):
            a, b = page.exact(f'{self.cfg.start}:00'), page.exact(f'{self.cfg.start+1}:00')
            if a and b and b.center[1] < 2320:
                break
            self.swipe(150, 2100, 150, 1150)
            page = self.page()
        else:
            raise RuntimeError('Time row unavailable')
        court = page.exact(f'{self.cfg.court}号场')
        if not court:
            raise RuntimeError('Court header moved out of view')
        x, y = court.center[0], (a.center[1] + b.center[1])//2
        # Some WeChat builds omit cell prices from accessibility; the exact
        # selection summary below is the authoritative availability check.
        prices = [n for n in page.nodes if n.visible and re.fullmatch(r'[¥￥]\d+(?:\.\d+)?', n.text)
                  and court.bounds[0] <= n.center[0] <= court.bounds[2]
                  and a.center[1] < n.center[1] < b.center[1]]
        if any(float(n.text[1:]) > self.cfg.ceiling for n in prices):
            raise RuntimeError('Cell price exceeds ceiling')
        self.check()
        self.d.click(x, y)
        page = self.wait(lambda p: selected_ok(p, self.cfg), timeout=3)
        check_amount(page, self.cfg.ceiling)
        self.log(f'Exact selection verified; {(time.monotonic()-started)*1000:.0f} ms')
        if dry:
            self.snapshot('latest')
            self.log('Dry run complete. Selection remains on phone; no order submitted.')
            return
        self.tap(page.exact('提交订单'))
        page = self.wait(lambda p: bool(p.exact('立即支付')))
        if not confirmation_ok(page, self.cfg, target):
            raise RuntimeError('Order date, venue, court or time mismatch; submission stopped')
        check_amount(page, self.cfg.ceiling)
        self.order_attempted = True
        self.tap(page.exact('立即支付'))  # Creates an unpaid order; exactly one attempt.
        page = self.wait(payment_active, timeout=12)
        self.log(f'Booking locked; {(time.monotonic()-started)*1000:.0f} ms. Pay manually on phone now.')
        self.snapshot('latest')
