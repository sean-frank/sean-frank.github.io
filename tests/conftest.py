"""Serve the built Jekyll site for Playwright."""

from __future__ import annotations

import http.client
import socket
import threading
import time
from collections.abc import Iterator
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"


class _Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_site(port: int) -> None:
    deadline = time.time() + 15
    last_error = ""
    while time.time() < deadline:
        try:
            connection = http.client.HTTPConnection("127.0.0.1", port, timeout=0.5)
            connection.request("GET", "/cook/")
            response = connection.getresponse()
            ok = response.status == 200
            connection.close()
            if ok:
                return
        except (TimeoutError, OSError, http.client.HTTPException) as exc:
            last_error = str(exc)
            time.sleep(0.1)
    raise RuntimeError(f"static site did not start: {last_error}")


@pytest.fixture(scope="session")
def live_server() -> Iterator[str]:
    if not SITE.exists():
        raise RuntimeError("Build the site first: bundle exec jekyll build")
    port = _free_port()
    server = ThreadingHTTPServer(("127.0.0.1", port), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        _wait_for_site(port)
        yield f"http://127.0.0.1:{port}"
    finally:
        server.shutdown()
        thread.join(timeout=5)


@pytest.fixture
def page() -> Iterator[Page]:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context()
        opened = context.new_page()
        try:
            yield opened
        finally:
            context.close()
            browser.close()
