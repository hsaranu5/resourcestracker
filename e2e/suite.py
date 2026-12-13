#!/usr/bin/env python3
"""Run every browser check:  python e2e/suite.py [--only words ...]

The base URL comes from E2E_BASE_URL (run.sh sets it). Checks live in
e2e/checks/, one file per group of plan items, and register themselves in the
order the plan builds them.
"""
import importlib, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import harness  # noqa: E402

ORDER = ['q0', 'c6', 'a1', 'a2', 'a3', 'a4', 'a6', 'a7', 'b1', 'b2', 'b3', 'b3d', 'b4', 'b4c', 'b4b', 'd1a', 'b5', 'b6', 'c5a', 'c5c', 'a5', 'a8', 'c1', 'c2', 'c2b', 'c3', 'c4a', 'c4c', 'c4d', 'c4e', 'c5b', 'd1c', 'd1b', 'd2', 'd2b', 'd3', 'e1', 'qr']

if __name__ == '__main__':
    for mod in ORDER:
        if (Path(__file__).resolve().parent / 'checks' / f'{mod}.py').exists():
            importlib.import_module(f'checks.{mod}')
    only = sys.argv[sys.argv.index('--only') + 1:] if '--only' in sys.argv else None
    sys.exit(harness.run(only))
