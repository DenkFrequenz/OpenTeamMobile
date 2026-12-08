import importlib.util
import json
import tempfile
import threading
import time
import unittest
import urllib.request
import urllib.error
import uuid
from unittest.mock import patch
from pathlib import Path
from http.server import ThreadingHTTPServer

spec = importlib.util.spec_from_file_location('lifecycle', Path(__file__).with_name('computer-lifecycle.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class ResetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.state, self.home, self.workspace, self.store, self.seed = [root / n for n in ('state','home','workspace','store','seed')]
        for path in (self.state, self.home, self.workspace, self.store, self.seed): path.mkdir()
        (self.home / 'sand-data').mkdir()
        (self.home / 'sand-data' / 'knowledge').write_text('keep knowledge')
        (self.home / '.pi').mkdir()
        (self.home / '.pi' / 'auth.json').write_text('keep provider key')
        (self.home / 'chrome-profile').mkdir()
        (self.home / 'chrome-profile' / 'cookie').write_text('discard session')
        (self.workspace / 'broken-file').write_text('discard file')
        (self.store / 'manifest.json').write_text('discard old snapshot')
        (self.seed / 'Documents').mkdir()
        self.roots = [(self.home, m.HOME_KEEP), (self.workspace,set()), (self.store,set())]
        self.tx = m.ResetTransaction(self.state, self.roots, self.seed)

    def test_reset_removes_environment_and_snapshot_preserves_product_data(self):
        self.tx.prepare(str(uuid.uuid4()))
        self.tx.commit()
        self.assertEqual((self.home/'sand-data/knowledge').read_text(),'keep knowledge')
        self.assertEqual((self.home/'.pi/auth.json').read_text(),'keep provider key')
        self.assertFalse((self.home/'chrome-profile').exists())
        self.assertEqual(list(self.workspace.iterdir()), [])
        self.assertEqual(list(self.store.iterdir()), [])
        self.assertTrue((self.home/'Documents').is_dir())
        self.assertFalse(self.tx.journal.exists())

    def test_failed_start_rolls_back_original_files_and_snapshot(self):
        self.tx.prepare(str(uuid.uuid4()))
        (self.workspace/'new-file').write_text('new partial state')
        self.tx.recover()
        self.assertEqual((self.workspace/'broken-file').read_text(),'discard file')
        self.assertFalse((self.workspace/'new-file').exists())
        self.assertEqual((self.store/'manifest.json').read_text(),'discard old snapshot')
        self.assertEqual((self.home/'chrome-profile/cookie').read_text(),'discard session')
        self.assertFalse((self.home/'Documents').exists())

    def test_symlink_entry_removed_without_touching_target(self):
        external = self.state/'outside'
        external.mkdir()
        (external/'safe').write_text('keep')
        (self.workspace/'link').symlink_to(external, target_is_directory=True)
        self.tx.prepare(str(uuid.uuid4())); self.tx.commit()
        self.assertEqual((external/'safe').read_text(),'keep')

    def test_replaced_root_is_rejected_before_mutating(self):
        self.workspace.rename(self.state/'moved')
        self.workspace.symlink_to(self.state/'moved', target_is_directory=True)
        with self.assertRaises(RuntimeError): self.tx.prepare(str(uuid.uuid4()))
        self.assertTrue((self.home/'chrome-profile/cookie').exists())

    def test_partial_move_is_rolled_back_after_process_crash(self):
        job = 'reset-' + str(uuid.uuid4())
        backup = self.state/job
        (backup/'0').mkdir(parents=True)
        (self.home/'chrome-profile').rename(backup/'0/chrome-profile')
        m.atomic(self.tx.journal, {'backup':job,'staged':False,'committed':False})
        self.tx.recover()
        self.assertTrue((self.home/'chrome-profile/cookie').exists())
        self.assertTrue((self.workspace/'broken-file').exists())


class FakeHost:
    def __init__(self, path):
        self.state = path
        self.tx = type('Tx', (), {'journal': path/'no-journal', 'recover': lambda _:None})()
        self.calls = []
        self.gate = threading.Event()
    def service(self, action, name): self.calls.append((action,name))
    def cancel_work(self, token): self.calls.append(('cancel', token)); self.gate.wait(2)
    def start(self): self.calls.append(('start',m.COMPUTER)); self.calls.append(('start',m.WORKER))
    def stop(self): self.calls.append(('stop',m.WORKER)); self.calls.append(('stop',m.COMPUTER))
    def prepare_reset(self, job_id): self.calls.append(('reset',job_id))


class ManagerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.host = FakeHost(Path(self.tmp.name)); self.manager = m.Manager(self.host)
        self.addCleanup(self.host.gate.set)
    def body(self, action='restart'):
        return {'action':action,'confirmation':'shared-computer','requestId':str(uuid.uuid4())}
    def finish(self):
        self.host.gate.set()
        for _ in range(100):
            if self.manager.view()['job']['state'] not in m.ACTIVE:return
            time.sleep(.01)
        self.fail('Job did not finish')
    def test_idempotent_request_and_concurrent_operation_rejected(self):
        body=self.body(); self.manager.submit(body,'Bearer x'); self.manager.submit(body,'Bearer x')
        with self.assertRaises(RuntimeError):self.manager.submit(self.body('reset'),'Bearer x')
        self.finish(); self.manager.submit(body,'Bearer x')
        self.assertEqual(self.host.calls.count(('start',m.COMPUTER)),1)
        self.assertFalse(any(c[0]=='reset' for c in self.host.calls))
        self.assertEqual(self.manager.view()['job']['state'],'completed')
    def test_reset_requires_explicit_scope_and_fixed_action(self):
        for body in ({**self.body('reset'),'confirmation':'bot'}, {**self.body(),'path':'/'}, self.body('reboot-server'), self.body([])):
            with self.assertRaises(ValueError):self.manager.submit(body,'Bearer x')
        self.assertEqual(self.host.calls,[])
    def test_authenticated_http_and_origin_checks(self):
        server = ThreadingHTTPServer(('127.0.0.1',0),m.handler(self.manager,lambda token:token=='Bearer valid'))
        thread=threading.Thread(target=server.serve_forever);thread.start()
        self.addCleanup(server.server_close);self.addCleanup(thread.join);self.addCleanup(server.shutdown)
        url=f'http://127.0.0.1:{server.server_port}/api/computer-lifecycle'
        for headers in ({},{'Authorization':'Bearer bad'},{'Authorization':'Bearer valid','Origin':'https://evil.example'}):
            with self.assertRaises(urllib.error.HTTPError) as err:urllib.request.urlopen(urllib.request.Request(url,headers=headers))
            self.assertIn(err.exception.code,(401,403))
            err.exception.close()
        req=urllib.request.Request(url,headers={'Authorization':'Bearer valid'})
        with urllib.request.urlopen(req) as response:self.assertEqual(json.load(response)['scope'],'shared-computer')
        self.assertEqual(self.host.calls,[])

    def test_api_unavailable_does_not_invalidate_user_session(self):
        server = ThreadingHTTPServer(('127.0.0.1',0),m.handler(self.manager))
        thread=threading.Thread(target=server.serve_forever);thread.start()
        self.addCleanup(server.server_close);self.addCleanup(thread.join);self.addCleanup(server.shutdown)
        with patch.object(m,'api',side_effect=ConnectionError('offline')):
            with self.assertRaises(urllib.error.HTTPError) as err:
                urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{server.server_port}/api/computer-lifecycle',headers={'Authorization':'Bearer valid'}))
            self.assertEqual(err.exception.code,503)
            err.exception.close()

    def test_start_failure_recovers_without_repeating_reset(self):
        original=self.host.start
        starts=[]
        def start():
            starts.append(1)
            if len(starts)==1:raise RuntimeError('failed start')
            original()
        self.host.start=start
        self.manager.submit(self.body('reset'),'Bearer x');self.finish()
        self.assertEqual(self.manager.view()['job']['error'],'maintenance_failed_recovered')
        self.assertEqual(len([c for c in self.host.calls if c[0]=='reset']),1)


if __name__ == '__main__': unittest.main()
