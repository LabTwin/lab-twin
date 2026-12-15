import contextlib
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer


class State:
    def __init__(self):
        self.enroll_calls = []
        self.batches = []
        self.shutdowns = 0
        self.errors = []
        self.token = "ltd_testtoken"
        self.revoked = False
        self.interval = 60
        self.fail_status = None
        self.reject_telemetry = None
        self.moved_calls = 0
        self.config_calls_with_token = 0


def make_handler(state: State):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, status, payload):
            raw = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                self.wfile.write(raw)

        def _body(self):
            n = int(self.headers.get("Content-Length") or 0)
            return json.loads(self.rfile.read(n) or b"{}")

        def _authed(self):
            if state.revoked or self.headers.get("Authorization") != f"Bearer {state.token}":
                self._send(401, {"ok": False, "message": "Agent token is invalid or revoked"})
                return False
            return True

        def do_GET(self):
            if self.path == "/api/health":
                return self._send(200, {"ok": True})
            if self.path == "/api/agent/config" and self.headers.get("Authorization"):
                state.config_calls_with_token += 1
            if self.path == "/api/agent/config" and self._authed():
                return self._send(200, {"ok": True, "data": {"intervalSeconds": state.interval}})
            if self.path == "/api/moved":
                state.moved_calls += 1
                self.send_response(302)
                self.send_header("Location", "/api/agent/config")
                self.send_header("Content-Length", "0")
                return self.end_headers()
            self._send(404, {"ok": False, "message": "nope"})

        def do_POST(self):
            body = self._body()
            if self.path == "/api/agent/enroll":
                state.enroll_calls.append(body)
                if body.get("code") != "GOOD-CODE":
                    return self._send(403, {"ok": False, "message": "This enrollment code is invalid, expired or already used up"})
                return self._send(
                    201,
                    {
                        "ok": True,
                        "data": {
                            "workstationId": "WS-TEST0001",
                            "token": state.token,
                            "name": body["name"],
                            "lab": "Lab A",
                            "intervalSeconds": state.interval,
                        },
                    },
                )
            if not self._authed():
                return
            if state.fail_status:
                return self._send(state.fail_status, {"ok": False, "message": "forced failure"})
            if self.path == "/api/agent/telemetry":
                if state.reject_telemetry:
                    return self._send(state.reject_telemetry, {"ok": False, "message": "samples[0]: ts is in the future"})
                state.batches.append(body["samples"])
                return self._send(202, {"ok": True, "stored": len(body["samples"]), "intervalSeconds": state.interval})
            if self.path == "/api/agent/shutdown":
                state.shutdowns += 1
                return self._send(200, {"ok": True})
            if self.path == "/api/agent/errors":
                state.errors.extend(body["errors"])
                return self._send(202, {"ok": True})
            self._send(404, {"ok": False, "message": "nope"})

    return Handler


class Server:
    def __init__(self, port=0):
        self.state = State()
        HTTPServer.allow_reuse_address = True
        self.httpd = HTTPServer(("127.0.0.1", port), make_handler(self.state))
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port}"

    def start(self):
        self.thread.start()
        return self

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()
