from __future__ import annotations

import contextlib
import logging
import logging.handlers
import os
import sys
import time
from pathlib import Path

import psutil

from .buffer import Buffer
from .client import ServerError, Unreachable, call
from .config import MAX_INTERVAL, MIN_INTERVAL, AgentConfig, Store

log = logging.getLogger("labtwin-agent")
BATCH = 100
# Seconds between reports of the same kind, so a persistent fault does not flood the server.
ERROR_REPORT_EVERY = 300
_last_rejection_report = 0.0


def setup_logging(home: Path, verbose: bool) -> None:
    home.mkdir(parents=True, exist_ok=True)
    handlers: list[logging.Handler] = [
        logging.handlers.RotatingFileHandler(home / "agent.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    ]
    if (sys.stdout is not None and sys.stdout.isatty()) or verbose:
        handlers.append(logging.StreamHandler(sys.stdout))
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", handlers=handlers, force=True)


# A recycled process id may belong to an unrelated program, so check the command line.
def _is_agent_process(pid: int) -> bool:
    try:
        command = " ".join(psutil.Process(pid).cmdline()).lower()
    except psutil.Error:
        return False
    return "labtwin" in command or "run_agent" in command


def acquire_lock(store: Store) -> bool:
    store.home.mkdir(parents=True, exist_ok=True)
    try:
        pid = int(store.lock_path.read_text())
        if pid != os.getpid() and psutil.pid_exists(pid) and _is_agent_process(pid):
            return False
    except (OSError, ValueError):
        pass
    store.lock_path.write_text(str(os.getpid()))
    return True


def flush(config: AgentConfig, queue: Buffer, store: Store) -> str:
    while queue.size():
        batch = queue.peek(BATCH)
        if not batch:
            queue.drop(queue.size())
            break
        try:
            reply = call(
                "POST", f"{config.server_url}/api/agent/telemetry", {"samples": batch}, token=config.token, ca_file=config.ca_file or None
            )
        except Unreachable as exc:
            store.write_state(last_error=f"unreachable: {exc}", last_error_at=time.time())
            return "retry"
        except ServerError as exc:
            if exc.status == 401:
                return "revoked"
            if 400 <= exc.status < 500 and exc.status not in (408, 429):
                log.error("server rejected a batch (%s); dropping it: %s", exc.status, exc)
                queue.drop(len(batch))
                _report_rejection(config, exc)
                continue
            store.write_state(last_error=f"server error {exc.status}", last_error_at=time.time())
            return "retry"
        queue.drop(len(batch))
        store.write_state(last_ok=time.time(), last_error=None)
        wanted = reply.get("intervalSeconds")
        if isinstance(wanted, int) and MIN_INTERVAL <= wanted <= MAX_INTERVAL and wanted != config.interval_seconds:
            log.info("reporting interval changed on the server: %ss -> %ss", config.interval_seconds, wanted)
            config.interval_seconds = wanted
            store.save(config)
    return "ok"


def _report_rejection(config: AgentConfig, exc: ServerError) -> None:
    global _last_rejection_report
    if time.time() - _last_rejection_report < ERROR_REPORT_EVERY:
        return
    _last_rejection_report = time.time()
    report_error(config, "batch_rejected", f"the server answered {exc.status}: {exc}")


def report_error(config: AgentConfig, code: str, message: str) -> None:
    with contextlib.suppress(ServerError, Unreachable):
        call(
            "POST",
            f"{config.server_url}/api/agent/errors",
            {"errors": [{"code": code, "message": message[:300]}]},
            token=config.token,
            timeout=8,
            ca_file=config.ca_file or None,
        )
