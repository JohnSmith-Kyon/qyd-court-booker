import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import load_defaults
from booker import Config


class DeviceDefaultsTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'device.local.json'

    def test_fresh_checkout_requires_explicit_device(self):
        with patch('shutil.which', return_value=sys.executable):
            defaults = load_defaults(self.path)
        self.assertEqual(defaults['adb'], sys.executable)
        self.assertEqual(defaults['serial'], '')
        with self.assertRaisesRegex(ValueError, 'serial'):
            Config(**defaults).validate()

    def test_missing_adb_leaves_field_empty(self):
        with patch('shutil.which', return_value=None):
            self.assertEqual(load_defaults(self.path)['adb'], '')

    def test_local_settings_override_path(self):
        device = {'adb': sys.executable, 'serial': 'test-device'}
        self.path.write_text(json.dumps(device), encoding='utf-8-sig')
        with patch('shutil.which', return_value=None):
            self.assertEqual(load_defaults(self.path), vars(Config(**device)))

    def test_local_settings_are_limited_to_device_strings(self):
        for data in [{'serial': 123}, {'court': 7}, {'mode': 'book'}, []]:
            with self.subTest(data=data):
                self.path.write_text(json.dumps(data), encoding='utf-8')
                with self.assertRaisesRegex(ValueError, 'device.local.json'):
                    load_defaults(self.path)
