#!/usr/bin/env python3
"""Opt-in native integration: real runtime, isolated paths/ports, no user reset."""
import importlib.util
import json
import os
import pwd
import shutil
import signal
import subprocess
import tempfile
import time
import urllib.request
import uuid
from pathlib import Path

spec=importlib.util.spec_from_file_location('lifecycle',Path(__file__).with_name('computer-lifecycle.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
assert os.geteuid()==0
root=Path(tempfile.mkdtemp(prefix='openteam-lifecycle-acceptance-',dir='/var/lib'))
root.chmod(0o755)
owner=pwd.getpwnam('openteam')
home,workspace,store,state,seed=[root/n for n in ('home','workspace','store','state','seed')]
for path in (home,workspace,store,state,seed):path.mkdir();os.chown(path,owner.pw_uid,owner.pw_gid)
for path in (home/'sand-data',home/'.pi/agent',home/'chrome-profile',seed/'Documents'):
    path.mkdir(parents=True,exist_ok=True)
for path in [home,*home.rglob('*')]:os.chown(path,owner.pw_uid,owner.pw_gid)
(home/'sand-data/retained-knowledge').write_text('KEEP')
(home/'.pi/agent/auth.json').write_text('{}')
(home/'chrome-profile/old-profile').write_text('REMOVE')
(workspace/'broken.txt').write_text('REMOVE')
(store/'old-snapshot-marker').write_text('REMOVE')

class IsolatedHost:
    def __init__(self):
        self.state=state;self.proc=None
        self.tx=m.ResetTransaction(state,[(home,m.HOME_KEEP),(workspace,set()),(store,set())],seed)
    def service(self,action,name):
        assert name in (m.COMPUTER,m.WORKER)
        if name==m.COMPUTER and action=='stop':self.stop()
    def cancel_work(self,_):pass
    def stop(self):
        if self.proc and self.proc.poll() is None:
            os.killpg(self.proc.pid,signal.SIGTERM)
            try:self.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                os.killpg(self.proc.pid,signal.SIGKILL);self.proc.wait(timeout=5)
        self.proc=None
    def start(self):
        for path in [home,*home.rglob('*'),workspace,store]:
            os.chown(path,owner.pw_uid,owner.pw_gid,follow_symlinks=False)
        env=dict(os.environ,HOME=str(home),USER='openteam',PATH='/usr/lib/openteam/bin:/opt/openteam/bin:/usr/bin:/bin',
            OPENTEAM_WORKSPACE_ROOT=str(workspace),OPENTEAM_AGENT_DATA_ROOT=str(home/'sand-data'),
            OPENTEAM_AGENT_DATA_CANONICAL_ROOT=str(home/'sand-data'),OPENTEAM_BOX_STORE_ROOT=str(store),
            OPENTEAM_PI_AGENT_DIR=str(home/'.pi/agent'),OPENTEAM_BOX_COPY_IN='0',
            OPENTEAM_COMPUTER_PORT='18990',OPENTEAM_COMPUTER_HOST='127.0.0.1',
            OPENTEAM_BROWSER_PROXY_PORT='18991',OPENTEAM_CONTROL_TOKEN='isolated-test-only',
            OPENTEAM_SERVER_URL='http://127.0.0.1:9',OPENTEAM_NODE_BINARY='/usr/bin/node')
        self.proc=subprocess.Popen(['/opt/openteam/bin/bun','/opt/openteam/source/apps/computer/dist/main.js'],
            env=env,cwd=workspace,user=owner.pw_uid,group=owner.pw_gid,extra_groups=[owner.pw_gid],
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
        for _ in range(90):
            try:
                with urllib.request.urlopen('http://127.0.0.1:18990/health',timeout=2) as response:
                    result=json.load(response)
                    assert response.status==200
                    return result
            except OSError:
                if self.proc.poll() is not None:raise RuntimeError('Isolated runtime failed to start')
                time.sleep(.5)
        raise RuntimeError('Isolated runtime did not become ready')
    def prepare_reset(self,id):self.tx.prepare(id)

host=IsolatedHost()
try:
    before=host.start()
    old_pid=host.proc.pid
    # A frozen process cannot cooperate in a clean shutdown.
    os.kill(host.proc.pid,signal.SIGSTOP)
    manager=m.Manager(host)
    manager.submit({'action':'reset','confirmation':'shared-computer','requestId':str(uuid.uuid4())},'isolated')
    for _ in range(240):
        job=manager.view()['job']
        if job['state'] not in m.ACTIVE:break
        time.sleep(.5)
    assert job['state']=='completed',job
    assert host.proc.pid!=old_pid
    assert (home/'sand-data/retained-knowledge').read_text()=='KEEP'
    assert (home/'.pi/agent/auth.json').read_text()=='{}'
    assert not (workspace/'broken.txt').exists()
    assert not (home/'chrome-profile/old-profile').exists()
    assert not (store/'old-snapshot-marker').exists()
    assert (home/'Documents').is_dir()
    assert not host.tx.journal.exists()
    print(json.dumps({'realRuntimeReset':True,'frozenRuntimeReplaced':True,'freshRuntimeHealthy':True,
        'workingFilesAndBrowserStateRemoved':True,'staleSnapshotRemoved':True,'agentDataAndAuthRetained':True,
        'productionEnvironmentUntouched':True}))
finally:
    host.stop()
    assert root.parent==Path('/var/lib') and root.name.startswith('openteam-lifecycle-acceptance-')
    shutil.rmtree(root)
