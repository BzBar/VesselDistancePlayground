"""Start the app: python -m app [--port N] [--no-browser | --window | --self-test].

The packaged executable opens its own window; `python -m app` opens the browser."""

import argparse
import logging
import socket
import sys
import threading
import webbrowser

import uvicorn

from .config import user_data_dir
from .main import create_app

HOST = "127.0.0.1"
DEFAULT_PORT = 8765


def free_port(preferred: int) -> int:
    """Return the preferred port, or any free one if it is taken."""
    for port in (preferred, 0):
        with socket.socket() as probe:
            try:
                probe.bind((HOST, port))
            except OSError:
                continue
            return probe.getsockname()[1]
    raise OSError("No free port available")


class Server(uvicorn.Server):
    """Opens the browser only once the server is really listening."""

    def __init__(self, config: uvicorn.Config, url: str | None) -> None:
        super().__init__(config)
        self.url = url

    async def startup(self, sockets=None) -> None:
        await super().startup(sockets=sockets)
        if self.url and self.started:
            threading.Thread(target=webbrowser.open, args=(self.url,), daemon=True).start()


def log_to_file_without_console() -> None:
    """A windowed .exe has no stdout or stderr; keep errors in a file instead."""
    if sys.stdout is None or sys.stderr is None:
        folder = user_data_dir()
        folder.mkdir(parents=True, exist_ok=True)
        sys.stdout = sys.stderr = open(folder / "app.log", "w", encoding="utf-8", buffering=1)
    logging.basicConfig(level=logging.WARNING)


def main() -> None:
    parser = argparse.ArgumentParser(prog="app")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--no-browser", action="store_true", help="server only")
    parser.add_argument("--window", action="store_true", help="open the desktop window (needs pywebview)")
    parser.add_argument("--self-test", action="store_true", help="check the build and exit")
    args = parser.parse_args()
    log_to_file_without_console()

    port = free_port(args.port)
    if args.self_test:
        from . import selftest

        selftest.run(HOST, port)
        print("Self-test passed.")
        return

    url = f"http://{HOST}:{port}"
    app = create_app()
    print(f"Vessel Distance Playground: {url}")
    print(f"Data folder: {user_data_dir()}")
    if args.window or (getattr(sys, "frozen", False) and not args.no_browser):
        from . import desktop

        desktop.run(app, HOST, port, user_data_dir())
        return
    config = uvicorn.Config(app, host=HOST, port=port, log_level="warning")
    Server(config, None if args.no_browser else url).run()


if __name__ == "__main__":
    main()
