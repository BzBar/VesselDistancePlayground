import sys
import types
import urllib.error
import urllib.request

import pytest

from app import desktop
from app.__main__ import free_port
from app.main import create_app


def alive(url):
    try:
        return urllib.request.urlopen(url + "/api/health", timeout=2).status == 200
    except (urllib.error.URLError, ConnectionError):
        return False


def fake_webview(monkeypatch, start):
    seen = {}
    module = types.SimpleNamespace(
        settings={},
        create_window=lambda title, url, **options: seen.update(url=url),
        start=lambda **options: start(seen, options),
    )
    monkeypatch.setitem(sys.modules, "webview", module)
    return seen, module


def test_server_stops_when_the_window_closes(tmp_path, monkeypatch):
    seen, module = fake_webview(monkeypatch, lambda seen, options: seen.update(alive=alive(seen["url"]), **options))

    desktop.run(create_app(tmp_path), "127.0.0.1", free_port(0), tmp_path)

    assert seen["alive"] is True
    assert not alive(seen["url"])
    assert module.settings["ALLOW_DOWNLOADS"] is True
    assert (seen["private_mode"], seen["storage_path"]) == (False, str(tmp_path / "webview"))


def test_browser_is_used_when_no_window_can_open(tmp_path, monkeypatch):
    def broken(seen, options):
        raise RuntimeError("no WebView2")

    fake_webview(monkeypatch, broken)
    opened = []
    monkeypatch.setattr(desktop.webbrowser, "open", opened.append)
    monkeypatch.setattr(desktop, "wait_for_user", lambda url: opened.append(alive(url)))

    desktop.run(create_app(tmp_path), "127.0.0.1", free_port(0), tmp_path)

    assert opened[1] is True  # still serving while the browser is in use
    assert not alive(opened[0])


def test_busy_port_gets_another_one():
    import socket

    with socket.socket() as taken:
        taken.bind(("127.0.0.1", 0))
        port = taken.getsockname()[1]
        assert free_port(port) != port


def test_server_that_cannot_start_is_reported(tmp_path):
    import socket

    with socket.socket() as taken:
        taken.bind(("127.0.0.1", 0))
        taken.listen()
        with pytest.raises((RuntimeError, SystemExit)):
            with desktop.serving(create_app(tmp_path), "127.0.0.1", taken.getsockname()[1]):
                pass
