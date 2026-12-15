from __future__ import annotations

import ipaddress
import json
import socket
import ssl
import urllib.error
import urllib.request
from urllib.parse import urlparse

from . import __version__


class Unreachable(Exception):
    pass


class ServerError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def check_server_url(url: str, allow_insecure: bool) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Server address must start with http:// or https://")
    if parsed.scheme == "http" and not allow_insecure:
        try:
            addresses = {ipaddress.ip_address(info[4][0]) for info in socket.getaddrinfo(parsed.hostname, None)}
        except (socket.gaierror, ValueError):
            addresses = set()
        local = bool(addresses) and all(a.is_private or a.is_loopback or a.is_link_local for a in addresses)
        if not local:
            raise ValueError(
                "Plain http is only allowed for local-network addresses. Use https, or pass --allow-insecure if you accept the risk."
            )
    return url.rstrip("/")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    # urllib would forward the Authorization header to wherever the redirect points.
    def redirect_request(self, *_args, **_kwargs):
        return None


def _opener(ca_file: str | None) -> urllib.request.OpenerDirector:
    handlers: list[urllib.request.BaseHandler] = [_NoRedirect()]
    if ca_file:
        handlers.append(urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=ca_file)))
    return urllib.request.build_opener(*handlers)


def call(method: str, url: str, body: dict | None = None, token: str | None = None, timeout: int = 20, ca_file: str | None = None) -> dict:
    headers = {"Content-Type": "application/json", "User-Agent": f"labtwin-agent/{__version__}", "X-Agent-Version": __version__}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body, allow_nan=False).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with _opener(ca_file).open(request, timeout=timeout) as response:
            return json.loads(response.read(1_000_000) or b"{}")
    except urllib.error.HTTPError as exc:
        if 300 <= exc.code < 400:
            raise ServerError(exc.code, "the server redirected the request; check the server address given at setup") from exc
        try:
            message = json.loads(exc.read(4096)).get("message", exc.reason)
        except ValueError:
            message = str(exc.reason)
        raise ServerError(exc.code, str(message)) from exc
    except (urllib.error.URLError, TimeoutError, OSError, ssl.SSLError) as exc:
        raise Unreachable(str(getattr(exc, "reason", exc))) from exc
