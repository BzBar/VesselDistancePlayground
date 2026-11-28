"""Native window around the local server, with the browser as a fallback."""

import ctypes
import logging
import sys
import threading
import time
import webbrowser
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

import uvicorn

TITLE = "Vessel Distance Playground"
log = logging.getLogger(__name__)


@contextmanager
def serving(app, host: str, port: int) -> Iterator[str]:
    """Run the server on a background thread; stop it when the block ends."""
    # log_config=None: a windowed .exe has no console for uvicorn's formatters.
    server = uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning", log_config=None))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.monotonic() + 30
    while not server.started:
        if not thread.is_alive() or time.monotonic() > deadline:
            raise RuntimeError("The local server did not start.")
        time.sleep(0.05)
    try:
        yield f"http://{host}:{port}"
    finally:
        server.should_exit = True
        thread.join(timeout=10)


def open_window(url: str, data_dir: Path) -> None:
    """Show the app window and return when the user closes it."""
    import webview

    webview.settings["ALLOW_DOWNLOADS"] = True  # CSV and GeoJSON exports
    webview.create_window(TITLE, url, width=1366, height=850, min_size=(900, 600))
    # Without Edge WebView2 pywebview would fall back to Internet Explorer, which cannot run the app.
    engine = "edgechromium" if sys.platform == "win32" else None
    webview.start(gui=engine, private_mode=False, storage_path=str(data_dir / "webview"))


def wait_for_user(url: str) -> None:
    """Keep serving the browser until the user asks to stop."""
    message = f"{TITLE} is running in your browser at {url}\n\n"
    if sys.platform == "win32":
        ctypes.windll.user32.MessageBoxW(None, message + "Press OK to stop it.", TITLE, 0x40)
    else:
        print(message + "Press Ctrl+C to stop it.", flush=True)
        threading.Event().wait()


def run(app, host: str, port: int, data_dir: Path) -> None:
    with serving(app, host, port) as url:
        try:
            open_window(url, data_dir)
        except Exception:  # missing runtime or GUI library: every kind ends in the browser
            log.exception("Cannot open the app window; using the browser instead")
            webbrowser.open(url)
            try:
                wait_for_user(url)
            except KeyboardInterrupt:
                pass
