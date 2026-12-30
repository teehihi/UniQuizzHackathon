"""Run integration suites with one fresh, isolated database."""
import subprocess
import sys
from local import ROOT, local_stack

if __name__ == '__main__':
    failed = []
    with local_stack() as env:
        for name in sys.argv[1:] or ['room-state', 'auth', 'study', 'uploads', 'rag']:
            if name not in ('room-state', 'auth', 'study', 'uploads', 'rag'):
                raise ValueError(name)
            p = subprocess.run(['node', '--test', f'qa/{name}.cjs'], cwd=ROOT, env=env, timeout=120)
            if p.returncode:
                failed.append(name)
    if failed:
        sys.exit('Failed ' + ', '.join(failed))
