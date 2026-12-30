"""Launch a temporary MongoDB, local API and built SPA. No live account or AI key."""
import contextlib
import json
import os
import pathlib
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
WEB, API = 'http://localhost:5173', 'http://127.0.0.1:5002/api'
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def request(path, data=None, token=None, method=None, status=200, timeout=15):
    assert path.startswith('/') and not path.startswith('//')
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(API + path, data=body, headers=headers, method=method)
    try:
        result = opener.open(req, timeout=timeout)
    except urllib.error.HTTPError as exc:
        result = exc
    with result:
        assert result.status == status, (path, result.status, status)
        return json.load(result)


def account():
    email = f'audit-{secrets.token_hex(6)}@example.test'
    password = secrets.token_urlsafe(18)
    user = request('/auth/register', {'email': email, 'password': password, 'fullName': 'Host QA'}, status=201)
    return email, password, user['token']


def deck(token, count=2, public=False):
    questions = [{'question': f'Bài tập {i} bằng bao nhiêu?', 'answer': f'Đúng {i}',
                  'options': [f'Đúng {i}', f'Sai {i}', 'Khác', 'Bỏ qua']} for i in range(1, count+1)]
    return request('/decks', {'title': 'Kiểm thử UniQuizz', 'questions': questions,
                              'isPublic': public, 'courseCode': 'DEMO'}, token, status=201)


def ready(proc, probe):
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f'{proc.args[0]} exited with {proc.returncode}')
        try:
            if probe():
                return
        except (OSError, ValueError):
            pass
        time.sleep(.1)
    raise TimeoutError(f'Could not start {proc.args[0]}')


def ping(port):
    with socket.create_connection(('127.0.0.1', port), .5):
        return True


@contextlib.contextmanager
def local_stack():
    mongod = os.getenv('MONGOD') or shutil.which('mongod')
    assert mongod and os.path.isabs(mongod), 'Provide the absolute path to mongod via MONGOD'
    assert not (ROOT / 'server/.env').exists(), 'Use a clean checkout without .env'
    for port in [5173, 5002, 27359]:
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(('127.0.0.1', port))
    with tempfile.TemporaryDirectory(prefix='uq-tests-') as tmp:
        env = dict(PATH=os.environ['PATH'], HOME=tmp, NODE_ENV='test', PORT='5002',
                   JWT_SECRET=secrets.token_hex(32), MONGO_URI='mongodb://127.0.0.1:27359/uq_local_qa',
                   MONGODB_URI='mongodb://127.0.0.1:27359/uq_local_qa', NO_PROXY='*')
        children = []

        def start(args, cwd):
            proc = subprocess.Popen(args, cwd=cwd, env=env, stdout=subprocess.DEVNULL,
                                    stderr=subprocess.DEVNULL)
            children.append(proc)
            return proc

        try:
            db = start([mongod, '--bind_ip', '127.0.0.1', '--port', '27359', '--dbpath', tmp,
                        '--wiredTigerCacheSizeGB', '0.25', '--quiet', '--nounixsocket',
                        '--setParameter', 'diagnosticDataCollectionEnabled=false'], ROOT)
            ready(db, lambda: ping(27359))
            api = start(['node', '-r', '../qa/fixture.cjs', 'server.js'], ROOT / 'server')
            ready(api, lambda: json.load(opener.open('http://127.0.0.1:5002/health',
                                                       timeout=1))['dbState'] == 'connected')
            vite = start(['node', 'node_modules/vite/bin/vite.js', 'preview', '--host', 'localhost',
                          '--port', '5173', '--strictPort'], ROOT / 'client')
            ready(vite, lambda: opener.open(WEB, timeout=1).status == 200)
            yield env
        finally:
            for child in reversed(children):
                if child.poll() is None:
                    child.terminate()
                    try:
                        child.wait(timeout=8)
                    except subprocess.TimeoutExpired:
                        child.kill()
                        child.wait()
