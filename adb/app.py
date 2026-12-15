"""Loopback-only UI for a single ADB booking worker."""
import datetime as dt
import json
import secrets
import shutil
import socket
import sys
import threading
import webbrowser
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from booker import Config, Runner, Stopped, TZ

ROOT = Path(__file__).resolve().parent
TOKEN = secrets.token_urlsafe(32)
LOCK = threading.Lock()
STOP = threading.Event()
STATE = {'running': False, 'stage': 'Idle', 'logs': [], 'screenshot': False}


def load_defaults(path):
    device = {}
    if path.is_file():
        device = json.loads(path.read_text(encoding='utf-8-sig'))
        if (not isinstance(device, dict) or device.keys() - {'adb', 'serial'}
                or not all(isinstance(value, str) for value in device.values())):
            raise ValueError('device.local.json accepts only adb and serial as strings')
    if 'adb' not in device:
        device['adb'] = shutil.which('adb') or ''
    return asdict(Config(**device))


def log(message):
    with LOCK:
        STATE['stage'] = message
        STATE['logs'].append(dt.datetime.now(TZ).strftime('%H:%M:%S.%f')[:-3] + '  ' + message)
        STATE['logs'] = STATE['logs'][-150:]


def worker(cfg, mode, when):
    runner = Runner(cfg, STOP, log, ROOT / 'runtime')
    try:
        if mode == 'probe':
            runner.connect()
            runner.search_page()
            log('Ready: correct search page and device display')
        else:
            runner.run(dry=mode == 'dry', scheduled=when)
    except Stopped as exc:
        log(str(exc) + ('; order may exist, check phone' if runner.order_attempted else ''))
    except Exception as exc:
        log('Stopped: ' + str(exc) + ('; order creation was attempted. Check phone; do not rerun blindly.' if runner.order_attempted else ''))
        try:
            runner.snapshot('latest')
        except Exception:
            pass
    finally:
        with LOCK:
            STATE['running'] = False
            STATE['screenshot'] = (ROOT / 'runtime/latest.png').exists()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, code, body, content_type='application/json'):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return self.headers.get('Host') in ('127.0.0.1:18765', 'localhost:18765')

    def do_GET(self):
        if not self.allowed():
            return self.send(403, {'error': 'Invalid host'})
        path = self.path.split('?')[0]
        if path == '/api/state':
            with LOCK:
                result = dict(STATE)
                result['logs'] = list(STATE['logs'])
            result.update(app='qyd-booker', token=TOKEN, defaults=self.server.defaults, now=dt.datetime.now(TZ).isoformat())
            return self.send(200, result)
        files = {'/': ('index.html', 'text/html; charset=utf-8'), '/app.js': ('app.js', 'text/javascript; charset=utf-8'), '/style.css': ('style.css', 'text/css; charset=utf-8'), '/latest.png': ('runtime/latest.png', 'image/png')}
        if path not in files:
            return self.send(404, {'error': 'Not found'})
        file, mime = files[path]
        target = ROOT / file
        if not target.exists():
            return self.send(404, {'error': 'No snapshot yet'})
        self.send(200, target.read_bytes(), mime)

    def do_POST(self):
        if (not self.allowed() or self.headers.get('X-Session-Token') != TOKEN
                or self.headers.get('Origin', '') not in ('http://127.0.0.1:18765', 'http://localhost:18765')):
            return self.send(403, {'error': 'Invalid local session'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size < 10000:
                raise ValueError('Invalid request size')
            data = json.loads(self.rfile.read(size))
            if self.path == '/api/stop':
                STOP.set()
                return self.send(200, {'ok': True})
            if self.path != '/api/start':
                return self.send(404, {'error': 'Not found'})
            cfg = Config(**data['config'])
            cfg.validate()
            mode = data['mode']
            if mode not in ('probe', 'dry', 'book', 'schedule'):
                raise ValueError('Invalid operation')
            when = None
            if mode == 'schedule':
                when = dt.datetime.fromisoformat(data['when']).replace(tzinfo=TZ)
                if not 0 < (when-dt.datetime.now(TZ)).total_seconds() <= 86400:
                    raise ValueError('Schedule must be within the next 24 hours (Shanghai time)')
            reference = (when or dt.datetime.now(TZ)).date()
            target = dt.date.fromisoformat(cfg.manual_date) if cfg.manual_date else reference+dt.timedelta(days=6)
            if mode != 'probe' and cfg.weekday != -1 and target.weekday() != cfg.weekday:
                raise ValueError(f'Target {target} does not match expected weekday')
            with LOCK:
                if STATE['running']:
                    raise ValueError('A worker is already running')
                STOP.clear()
                STATE.update(running=True, stage='Starting', logs=[], screenshot=False)
            threading.Thread(target=worker, args=(cfg, mode, when), daemon=True).start()
            self.send(200, {'ok': True})
        except (ValueError, TypeError, KeyError) as exc:
            self.send(400, {'error': str(exc)})


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def __init__(self, *args, **kwargs):
        self.defaults = load_defaults(ROOT / 'device.local.json')
        super().__init__(*args, **kwargs)

    def server_bind(self):
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


if __name__ == '__main__':
    server = LocalServer(('127.0.0.1', 18765), Handler)
    if '--no-browser' not in sys.argv:
        webbrowser.open('http://127.0.0.1:18765')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        STOP.set()
    finally:
        server.server_close()
