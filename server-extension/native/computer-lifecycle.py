#!/usr/bin/env python3
"""Out-of-process maintenance for the native shared OpenTeam computer.

No caller-supplied commands, service names or paths. The API remains available
while the computer is stopped. User sessions are validated by OpenTeam itself.
"""
import concurrent.futures
import json
import os
import pwd
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

STATE = Path('/var/lib/openteam-computer-manager')
COMPUTER = 'openteam-computer.service'
WORKER = 'openteam-worker.service'
ORIGINS = {'https://localhost', 'http://localhost', 'capacitor://localhost'}
if os.environ.get('OPENTEAM_PUBLIC_ORIGIN'):
    ORIGINS.add(os.environ['OPENTEAM_PUBLIC_ORIGIN'].rstrip('/'))
HOME_KEEP = {'sand-data', 'agent-data', '.pi', '.openteam-orphaned-agent-data'}
ACTIVE = {'queued', 'running'}


def now():
    return datetime.now(timezone.utc).isoformat()


def atomic(path, value):
    tmp = path.with_suffix('.tmp')
    with tmp.open('w') as stream:
        json.dump(value, stream)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(tmp, path)


def api(path, token, method='GET'):
    req = urllib.request.Request('http://127.0.0.1:8787' + path,
        data=b'{}' if method == 'POST' else None, method=method,
        headers={'Authorization': token, 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=6) as response:
        return json.load(response)


def checked_directory(path):
    # Never traverse a replaced root, including a symlink in a parent component.
    if path.resolve() != path or path.is_symlink() or not path.is_dir():
        raise RuntimeError('Unsafe maintenance directory: ' + str(path))
    return path


def remove_entry(path):
    if path.is_symlink() or not path.is_dir():
        path.unlink(missing_ok=True)
    else:
        shutil.rmtree(path)


class ResetTransaction:
    def __init__(self, state, roots, seed):
        self.state, self.roots, self.seed = state, roots, seed
        self.journal = state / 'reset.json'

    def prepare(self, job_id):
        if self.journal.exists():
            raise RuntimeError('Unfinished reset requires recovery')
        for root, _ in self.roots:
            checked_directory(root)
        checked_directory(self.seed)
        backup = self.state / ('reset-' + str(uuid.UUID(job_id)))
        backup.mkdir(mode=0o700)
        atomic(self.journal, {'backup': backup.name, 'staged': False, 'committed': False})
        for index, (root, keep) in enumerate(self.roots):
            dest = backup / str(index)
            dest.mkdir(mode=0o700)
            for entry in list(root.iterdir()):
                if entry.name not in keep:
                    entry.rename(dest / entry.name)
        atomic(self.journal, {'backup': backup.name, 'staged': True, 'committed': False})
        shutil.copytree(self.seed, self.roots[0][0], dirs_exist_ok=True, symlinks=True)

    def recover(self):
        if not self.journal.exists():
            return
        data = json.loads(self.journal.read_text())
        if not re.fullmatch(r'reset-[0-9a-f-]{36}', data['backup']):
            raise RuntimeError('Invalid recovery journal')
        backup = self.state / data['backup']
        if data['committed'] and not backup.exists():
            self.journal.unlink()
            return
        checked_directory(backup)
        if not data['committed']:
            for index, (root, keep) in enumerate(self.roots):
                checked_directory(root)
                saved = backup / str(index)
                if data['staged']:
                    for entry in list(root.iterdir()):
                        if entry.name not in keep:
                            remove_entry(entry)
                if saved.exists():
                    checked_directory(saved)
                    for entry in list(saved.iterdir()):
                        target = root / entry.name
                        if target.exists() or target.is_symlink():
                            remove_entry(target)
                        entry.rename(target)
        shutil.rmtree(backup)
        self.journal.unlink()

    def commit(self):
        data = json.loads(self.journal.read_text())
        data['committed'] = True
        atomic(self.journal, data)
        self.recover()


class Host:
    def __init__(self, state=STATE):
        self.state = state
        self.home = Path('/home/box')
        self.roots = [(self.home, HOME_KEEP), (Path('/workspace'), set()),
                      (Path('/srv/openteam/box-store'), set()),
                      (self.home / '.pi/agent/terminals', set())]
        self.tx = ResetTransaction(state, self.roots, state / 'seed')

    def service(self, action, name):
        if action not in {'stop', 'start', 'reset-failed'} or name not in {WORKER, COMPUTER}:
            raise RuntimeError('Invalid service operation')
        subprocess.run(['/usr/bin/systemctl', action, name], check=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=100)

    def health(self):
        try:
            with urllib.request.urlopen('http://127.0.0.1:8790/health', timeout=2) as response:
                return response.status == 200
        except (OSError, urllib.error.URLError):
            return False

    def stop(self):
        self.service('stop', WORKER)
        self.service('stop', COMPUTER)

    def start(self):
        self.service('reset-failed', COMPUTER)
        self.service('start', COMPUTER)
        deadline = time.monotonic() + 60
        while not self.health():
            if time.monotonic() > deadline:
                raise RuntimeError('Computer did not become ready')
            time.sleep(1)
        self.service('reset-failed', WORKER)
        self.service('start', WORKER)

    def cancel_work(self, token):
        snapshot = api('/api/v0/client-bootstrap', token)
        ids = [r['id'] for r in snapshot.get('activeRuns', []) if r['status'] in ACTIVE]
        def cancel(run_id):
            if not re.fullmatch(r'[a-zA-Z0-9_-]+', run_id):
                raise RuntimeError('Invalid run ID')
            try:
                # Upstream records requestStoppedAt before contacting the runtime.
                # A stuck runtime may time out; the subsequent service stop kills it.
                api('/api/v0/runs/' + run_id + '/cancel', token, 'POST')
            except (OSError, urllib.error.URLError):
                pass
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(cancel, ids))

    def seed_permissions(self):
        owner = pwd.getpwnam('openteam')
        # Only new seed entries; never recurse into retained data or symlinks.
        for entry in self.home.iterdir():
            if entry.name in HOME_KEEP:
                continue
            for current, dirs, files in os.walk(entry, followlinks=False):
                os.chown(current, owner.pw_uid, owner.pw_gid, follow_symlinks=False)
                for name in dirs + files:
                    os.chown(Path(current) / name, owner.pw_uid, owner.pw_gid, follow_symlinks=False)
            os.chown(entry, owner.pw_uid, owner.pw_gid, follow_symlinks=False)
        for name in ('bots', 'shared'):
            path = Path('/workspace') / name
            path.mkdir(exist_ok=True)
            os.chown(path, owner.pw_uid, owner.pw_gid)

    def prepare_reset(self, job_id):
        # Terminal records are disposable and may already have been deleted in
        # a damaged environment. Recreate missing parents without following links.
        owner = pwd.getpwnam('openteam')
        for path in (self.home / '.pi', self.home / '.pi/agent', self.home / '.pi/agent/terminals'):
            if not path.exists() and not path.is_symlink():
                path.mkdir(mode=0o700)
                os.chown(path, owner.pw_uid, owner.pw_gid)
            checked_directory(path)
        self.tx.prepare(job_id)
        self.seed_permissions()


class Manager:
    def __init__(self, host):
        self.host = host
        self.file = host.state / 'state.json'
        self.lock = threading.RLock()
        self.value = json.loads(self.file.read_text()) if self.file.exists() else {'job': None, 'recentIds': []}
        if self.value['job'] and self.value['job']['state'] in ACTIVE:
            # Recover a interrupted daemon/reset transaction rather than repeat a reset.
            threading.Thread(target=self.recover, daemon=False).start()

    def save(self):
        atomic(self.file, self.value)

    def phase(self, phase, state='running', error=None):
        with self.lock:
            self.value['job'].update(phase=phase, state=state, updatedAt=now(), error=error)
            self.save()

    def view(self):
        with self.lock:
            return {'version': 1, 'scope': 'shared-computer', 'supported': ['restart', 'reset'],
                    'job': dict(self.value['job']) if self.value['job'] else None}

    def submit(self, body, token):
        if (not isinstance(body, dict) or set(body) != {'action', 'confirmation', 'requestId'}
            or not isinstance(body['action'], str) or body['action'] not in {'restart', 'reset'} or body['confirmation'] != 'shared-computer'
            or not isinstance(body['requestId'], str)
            or not re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', body['requestId'])):
            raise ValueError('invalid_request')
        with self.lock:
            job = self.value['job']
            if job and body['requestId'] == job['id']:
                if job['action'] != body['action']:
                    raise RuntimeError('request_conflict')
                return self.view()
            if body['requestId'] in self.value['recentIds']:
                raise RuntimeError('request_already_completed')
            if job and job['state'] in ACTIVE:
                raise RuntimeError('maintenance_in_progress')
            self.value['recentIds'] = (self.value['recentIds'] + [body['requestId']])[-128:]
            self.value['job'] = {'id': body['requestId'], 'action': body['action'], 'state': 'queued',
                                 'phase': 'stopping', 'startedAt': now(), 'updatedAt': now(), 'error': None}
            self.save()
            threading.Thread(target=self.execute, args=(token,), daemon=False).start()
            return self.view()

    def execute(self, token):
        try:
            self.phase('stopping')
            self.host.service('stop', WORKER)
            self.host.cancel_work(token)
            self.host.service('stop', COMPUTER)
            if self.value['job']['action'] == 'reset':
                self.phase('resetting')
                self.host.prepare_reset(self.value['job']['id'])
            self.phase('starting')
            self.host.start()
            if self.host.tx.journal.exists():
                # Durable commit intent after the fresh runtime is healthy.
                # A manager crash during cleanup must not undo a successful reset.
                self.phase('finishing')
                self.host.tx.commit()
            self.phase('ready', 'completed')
        except Exception as error:
            print('Computer maintenance failed: ' + type(error).__name__, flush=True)
            self.recover()

    def recover(self):
        try:
            finishing = self.value['job']['phase'] == 'finishing'
            self.phase('recovering')
            self.host.stop()
            if finishing and self.host.tx.journal.exists():
                self.host.tx.commit()
            else:
                self.host.tx.recover()
            self.host.start()
            if finishing:
                self.phase('ready', 'completed')
            else:
                self.phase('failed', 'failed', 'maintenance_failed_recovered')
        except Exception as error:
            print('Computer recovery failed: ' + type(error).__name__, flush=True)
            self.phase('failed', 'failed', 'maintenance_failed')


def handler(manager, authenticate=None):
    class AuthUnavailable(Exception):
        pass
    def valid_session(token):
        try:
            value = api('/api/auth/get-session?disableCookieCache=true', token)
            return bool(value and value.get('session', {}).get('id') and value.get('user', {}).get('id'))
        except urllib.error.HTTPError as error:
            if error.code in (401, 403):
                return False
            raise AuthUnavailable() from error
        except Exception as error:
            raise AuthUnavailable() from error
    authenticate = authenticate or valid_session

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass  # Never log Authorization headers or session data.

        def reply(self, code, data):
            payload = json.dumps(data).encode()
            self.send_response(code)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Cache-Control', 'no-store, private')
            self.send_header('Content-Length', str(len(payload)))
            self.send_header('Vary', 'Origin')
            origin = self.headers.get('Origin')
            if origin in ORIGINS:
                self.send_header('Access-Control-Allow-Origin', origin)
                self.send_header('Access-Control-Allow-Headers', 'authorization, content-type')
                self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.end_headers()
            self.wfile.write(payload)

        def do_OPTIONS(self):
            self.reply(204, {})

        def dispatch(self):
            if self.path != '/api/computer-lifecycle':
                return self.reply(404, {'error': {'code': 'not_found'}})
            if self.headers.get('Origin') and self.headers['Origin'] not in ORIGINS:
                return self.reply(403, {'error': {'code': 'invalid_origin'}})
            token = self.headers.get('Authorization', '')
            if not token.startswith('Bearer ') or len(token) > 4096:
                return self.reply(401, {'error': {'code': 'session_required'}})
            try:
                authenticated = authenticate(token)
            except AuthUnavailable:
                return self.reply(503, {'error': {'code': 'auth_unavailable'}})
            if not authenticated:
                return self.reply(401, {'error': {'code': 'session_required'}})
            if self.command == 'GET':
                return self.reply(200, manager.view())
            try:
                size = int(self.headers.get('Content-Length', 0))
                if size < 1 or size > 512 or self.headers.get_content_type() != 'application/json':
                    raise ValueError('invalid_request')
                body = json.loads(self.rfile.read(size))
                result = manager.submit(body, token)
            except ValueError:
                return self.reply(400, {'error': {'code': 'invalid_request'}})
            except RuntimeError as error:
                return self.reply(409, {'error': {'code': str(error)}})
            return self.reply(202, result)

        do_GET = dispatch
        do_POST = dispatch
    return Handler


if __name__ == '__main__':
    os.umask(0o077)
    checked_directory(STATE)
    server = ThreadingHTTPServer(('127.0.0.1', 8794), handler(Manager(Host())))
    server.serve_forever()
