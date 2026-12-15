import datetime as dt
import sys
import threading
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from booker import Config, Node, Page, Runner, Stopped, check_amount, confirmation_ok, payment_active, selected_ok

FIXTURES = Path(__file__).parent / 'fixtures'


def fixture(name):
    return (FIXTURES / (name+'.xml')).read_text(encoding='utf-8')


class FakeDevice:
    def __init__(self, ambiguous=False):
        self.state = 'search'
        self.clicked = []
        self.ambiguous = ambiguous

    def window_size(self):
        return (1200, 2670)

    def app_current(self):
        return {'package': 'com.tencent.mm'}

    def dump_hierarchy(self, **kwargs):
        xml = fixture(self.state)
        if self.state == 'venue':
            xml = xml.replace('text="11-20" bounds="[0,0][0,0]"', 'text="11-20" bounds="[734,1790][864,1868]"')
            xml = xml.replace('text="11-21" bounds="[0,0][0,0]"', 'text="11-21" bounds="[958,1790][1079,1868]"')
        return xml

    def click(self, x, y):
        page = Page(self.dump_hierarchy())
        node = next((n for n in page.nodes if n.visible and n.center == (x,y)), None)
        label = node.text if node else 'cell'
        self.clicked.append(label)
        if label == '确认支付':
            raise AssertionError('Final payment was clicked')
        if self.state == 'search':
            self.state = 'venue'
        elif self.state == 'venue' and label == '11-20':
            self.state = 'grid'
        elif self.state == 'scrolled':
            self.state = 'selected'
        elif label == '提交订单':
            self.state = 'confirmation'
        elif label == '立即支付':
            if self.ambiguous:
                raise TimeoutError('Ambiguous device transport response')
            self.state = 'payment'

    def swipe(self, *args, **kwargs):
        if self.state == 'grid':
            self.state = 'scrolled'


class ParserTests(unittest.TestCase):
    def test_cached_pages_are_ignored(self):
        root = ET.fromstring(fixture('search'))
        root.append(ET.fromstring(fixture('payment'))[0])
        page = Page(ET.tostring(root, encoding='unicode'))
        self.assertFalse(page.exact('确认支付'))
        self.assertFalse(payment_active(page))

    def test_year_rollover(self):
        page = Page('<hierarchy><node text="12-31" bounds="[1,1][2,2]"/><node text="01-01" bounds="[1,1][2,2]"/></hierarchy>')
        self.assertEqual(max(page.dates(dt.date(2026,12,30))), dt.date(2027,1,1))

    def test_exact_selection_and_count(self):
        cfg = Config()
        xml = fixture('selected')
        self.assertTrue(selected_ok(Page(xml), cfg))
        self.assertFalse(selected_ok(Page(xml.replace('12:00-13:00','11:00-12:00')), cfg))
        self.assertFalse(selected_ok(Page(xml.replace('已选场次(1)','已选场次(2)')), cfg))
        cfg.court = 3
        self.assertFalse(selected_ok(Page(xml), cfg))

    def test_confirmation_guards(self):
        page = Page(fixture('confirmation'))
        self.assertTrue(confirmation_ok(page, Config(), dt.date(2026,11,20)))
        self.assertFalse(confirmation_ok(page, Config(), dt.date(2026,11,21)))
        self.assertFalse(confirmation_ok(page, Config(court=1), dt.date(2026,11,20)))
        check_amount(page, 48)  # Ignores unselected CNY 54 alternative.
        with self.assertRaises(RuntimeError):
            check_amount(page, 45)

    def test_payment_requires_live_countdown(self):
        self.assertTrue(payment_active(Page(fixture('payment'))))
        self.assertFalse(payment_active(Page(fixture('payment').replace('2分43秒','0分0秒'))))

    def test_unpaid_order_block(self):
        self.assertTrue(Page('<hierarchy><node text="去支付" bounds="[1,1][2,2]"/></hierarchy>').blocked())


class RunnerTests(unittest.TestCase):
    def runner(self, device):
        cfg = Config(manual_date='2026-11-20', weekday=4)
        r = Runner(cfg, threading.Event(), lambda m: None, FIXTURES, device)
        r.snapshot = lambda name: None
        return r

    @patch.object(Config, 'validate')
    def test_dry_run_stops_before_submit(self, _):
        device = FakeDevice()
        self.runner(device).run(dry=True)
        self.assertEqual(device.state, 'selected')
        self.assertNotIn('提交订单', device.clicked)

    @patch.object(Config, 'validate')
    def test_booking_stops_at_payment(self, _):
        device = FakeDevice()
        self.runner(device).run(dry=False)
        self.assertEqual(device.state, 'payment')
        self.assertEqual(device.clicked.count('立即支付'), 1)
        self.assertNotIn('确认支付', device.clicked)

    @patch.object(Config, 'validate')
    def test_ambiguous_creation_is_not_retried(self, _):
        device = FakeDevice(ambiguous=True)
        runner = self.runner(device)
        with self.assertRaises(TimeoutError):
            runner.run(dry=False)
        self.assertTrue(runner.order_attempted)
        self.assertEqual(device.clicked.count('立即支付'), 1)

    def test_final_button_cannot_be_tapped(self):
        runner = self.runner(FakeDevice())
        with self.assertRaises(RuntimeError):
            runner.tap(Node('确认支付', (0,0,10,10)))

    def test_stop_prevents_actions(self):
        device = FakeDevice()
        runner = self.runner(device)
        runner.stop.set()
        with self.assertRaises(Stopped):
            runner.tap(Node('立即支付', (0,0,10,10)))
        self.assertEqual(device.clicked, [])

    @patch.object(Config, 'validate')
    def test_weekday_mismatch_prevents_navigation(self, _):
        device = FakeDevice()
        runner = self.runner(device)
        runner.cfg.weekday = 6
        with self.assertRaisesRegex(RuntimeError, 'weekday'):
            runner.run(dry=False)
        self.assertEqual(device.clicked, [])

    def test_existing_payment_is_not_success(self):
        device = FakeDevice()
        device.state = 'payment'
        with self.assertRaisesRegex(RuntimeError, 'search results'):
            self.runner(device).search_page()


if __name__ == '__main__':
    unittest.main()
