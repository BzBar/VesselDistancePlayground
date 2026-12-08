#!/usr/bin/env python3
"""Build a standalone executable with one command: python build.py

On Windows this produces dist/VesselDistancePlayground.exe. PyInstaller cannot
cross-compile, so run it on the system you are building for.
Needs Python 3.10+ and Node.js 20.19+ or 22.12+, and internet for the first run.
"""

import os
import subprocess
import sys

from run import BACKEND, FRONTEND, ROOT, VENV_PYTHON, ensure_node, ensure_python, run

NAME = "VesselDistancePlayground"
ICONS = {"win32": "icon.ico", "darwin": "icon.icns"}  # from scripts/make_icons.py; Linux has none


def main() -> None:
    if sys.version_info < (3, 10):
        sys.exit("Python 3.10 or newer is required.")
    try:
        ensure_python()
        npm = ensure_node()
        print("Installing build tools...")
        run([VENV_PYTHON, "-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", BACKEND / "requirements-build.txt"])
        print("Building frontend...")
        run([npm, "run", "build"], FRONTEND)

        print("Packaging...")
        windowed = ["--windowed"] if sys.platform == "win32" else []
        icon = ["--icon", ROOT / "assets" / ICONS[sys.platform]] if sys.platform in ICONS else []
        run([
            VENV_PYTHON, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile", *windowed, *icon,
            "--name", NAME,
            "--distpath", ROOT / "dist",
            "--workpath", ROOT / "build",
            "--specpath", ROOT / "build",
            "--paths", BACKEND,
            "--add-data", f"{FRONTEND / 'dist'}{os.pathsep}frontend/dist",
            "--collect-all", "pyproj",  # includes the PROJ database
            "--collect-all", "shapely",
            "--collect-all", "webview",
            "--collect-submodules", "uvicorn",
            BACKEND / "desktop_entry.py",
        ])

        executable = ROOT / "dist" / (NAME + (".exe" if sys.platform == "win32" else ""))
        print("Checking the build...")
        run([executable, "--self-test"])
        print(f"Built {executable}")
    except subprocess.CalledProcessError as error:
        print("Build failed. A windowed .exe writes its errors to app.log in %APPDATA%\\VesselDistancePlayground.")
        sys.exit(error.returncode)


if __name__ == "__main__":
    main()
