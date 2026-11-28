#!/usr/bin/env python3
"""One command to set up and run Vessel Distance Playground (macOS and Windows).

    python run.py              build and start the app, open the browser
    python run.py --no-browser same, without opening the browser
    python run.py --port 9000  prefer another port
    python run.py test         run backend and frontend tests

Needs Python 3.10+ and Node.js 20.19+ or 22.12+.
"""

import hashlib
import shutil
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
VENV = ROOT / ".venv"
VENV_PYTHON = VENV / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def run(command: list, cwd: Path = ROOT) -> None:
    subprocess.run([str(part) for part in command], cwd=cwd, check=True)


def is_current(stamp: Path, sources: list[Path]) -> tuple[bool, str]:
    digest = hashlib.sha256(b"".join(p.read_bytes() for p in sources if p.exists())).hexdigest()
    return stamp.exists() and stamp.read_text() == digest, digest


def ensure_python() -> None:
    if not VENV_PYTHON.exists():
        print("Creating Python environment...")
        venv.create(VENV, with_pip=True)
    requirements = BACKEND / "requirements-dev.txt"
    stamp = VENV / ".requirements.sha256"
    current, digest = is_current(stamp, [BACKEND / "requirements.txt", requirements])
    if not current:
        print("Installing Python packages...")
        run([VENV_PYTHON, "-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", requirements])
        stamp.write_text(digest)


def ensure_node() -> str:
    npm = shutil.which("npm")
    if not npm:
        sys.exit("Node.js is required. Install it from https://nodejs.org and run again.")
    modules = FRONTEND / "node_modules"
    lock = FRONTEND / "package-lock.json"
    manifest = FRONTEND / "package.json"
    stamp = modules / ".package.sha256"
    if not is_current(stamp, [manifest, lock])[0]:
        print("Installing frontend packages...")
        run([npm, "ci" if lock.exists() else "install", "--no-fund", "--no-audit"], FRONTEND)
        # Hash after installing: npm may have just written the lock file.
        stamp.write_text(is_current(stamp, [manifest, lock])[1])
    return npm


def main() -> None:
    if sys.version_info < (3, 10):
        sys.exit("Python 3.10 or newer is required.")
    args = sys.argv[1:]
    try:
        ensure_python()
        npm = ensure_node()
        if args[:1] == ["test"]:
            run([VENV_PYTHON, "-m", "pytest", "-q"], BACKEND)
            run([npm, "test"], FRONTEND)
            return
        print("Building frontend...")
        run([npm, "run", "build"], FRONTEND)
        run([VENV_PYTHON, "-m", "app", *args], BACKEND)
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
