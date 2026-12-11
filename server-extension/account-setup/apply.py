#!/usr/bin/env python3
"""Apply the account setup extension to its verified OpenTeam source baseline."""
import argparse
import hashlib
import json
from pathlib import Path
import os

HERE = Path(__file__).resolve().parent

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None

def prepare(root):
    root = root.resolve(strict=True)
    changes = []
    for entry in json.loads((HERE / 'manifest.json').read_text())['files']:
        target = (root / entry['file']).resolve()
        source = (HERE / 'files' / entry['file']).resolve()
        if not target.is_relative_to(root) or not source.is_relative_to((HERE / 'files').resolve()):
            raise ValueError('File path leaves the source checkout')
        if sha(source) != entry['after']:
            raise ValueError('Extension file checksum differs: ' + entry['file'])
        current = sha(target)
        if current == entry['after']:
            continue
        if current != entry['before']:
            raise ValueError('Source baseline differs: ' + entry['file'])
        changes.append((source, target))
    return changes

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    changes = prepare(args.checkout)
    if not args.check:
        for source, target in changes:
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_name(target.name + '.account-update')
            temporary.write_bytes(source.read_bytes())
            if target.exists():
                os.chmod(temporary, target.stat().st_mode)
            temporary.replace(target)
    print(json.dumps({'files': len(changes), 'applied': not args.check}))

if __name__ == '__main__':
    main()
