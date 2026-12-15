from __future__ import annotations

import argparse
import contextlib
import json
import logging
import logging.handlers
import signal
import sys
import threading
import time
from pathlib import Path

from . import __version__, service
from .buffer import Buffer
from .client import ServerError, Unreachable, call, check_server_url
from .collector import Collector
from .config import MAX_INTERVAL, MIN_INTERVAL, AgentConfig, Store, bundle_dir, default_home
from .hardware import hardware_info, machine_uid
from .runtime import acquire_lock, flush, report_error, setup_logging

log = logging.getLogger("labtwin-agent")
BATCH = 100
# Seconds between reports of the same kind, so a persistent fault does not flood the server.
ERROR_REPORT_EVERY = 300
_last_rejection_report = 0.0


def _ask(prompt: str, default: str = "") -> str:
    suffix = f" [{default}]" if default else ""
    return input(f"{prompt}{suffix}: ").strip() or default


def _enroll_file(store: Store) -> dict:
    for path in (bundle_dir() / "enroll.json", Path.cwd() / "enroll.json", store.home / "enroll.json"):
        if path.is_file():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                data["_path"] = str(path)
                return data
            except ValueError:
                continue
    return {}


def cmd_setup(args, store: Store) -> int:
    current = store.load()
    if current.enrolled and not args.force:
        print(f"This computer is already enrolled as '{current.name}'. Use --force to enroll again.")
        return 0
    preset = _enroll_file(store)
    interactive = sys.stdin is not None and sys.stdin.isatty()
    server = args.server or preset.get("server_url") or (_ask("Server address (e.g. http://192.168.1.10:5000)") if interactive else "")
    code = args.code or preset.get("code") or (_ask("Enrollment code") if interactive else "")
    if not server or not code:
        print("A server address and an enrollment code are required (see --help).", file=sys.stderr)
        return 2
    try:
        server = check_server_url(server, args.allow_insecure)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2
    ca_file = args.ca_file or preset.get("ca_file") or ""
    hardware = hardware_info()
    body = {
        "code": code,
        "deviceUid": machine_uid(),
        "agentVersion": __version__,
        "name": args.name or hardware["hostname"],
        "hardware": hardware,
    }
    try:
        reply = call("POST", f"{server}/api/agent/enroll", body, ca_file=ca_file or None)["data"]
    except ServerError as exc:
        print(f"The server refused enrollment: {exc}", file=sys.stderr)
        return 1
    except Unreachable as exc:
        print(f"Could not reach {server}: {exc}", file=sys.stderr)
        return 1
    store.save(
        AgentConfig(
            server_url=server,
            workstation_id=reply["workstationId"],
            token=reply["token"],
            name=reply["name"],
            lab=reply.get("lab", ""),
            interval_seconds=int(reply["intervalSeconds"]),
            allow_insecure=args.allow_insecure,
            ca_file=ca_file,
        )
    )
    if preset.get("_path"):
        with contextlib.suppress(OSError):
            Path(preset["_path"]).unlink()
    print(f"Enrolled as '{reply['name']}' ({reply['workstationId']}). Settings are stored in {store.home}")
    print("The reporting interval is managed from the LabTwin dashboard.")
    return 0


def cmd_run(args, store: Store) -> int:
    config = store.load()
    if not config.enrolled:
        print("This computer is not enrolled yet. Run: labtwin-agent setup", file=sys.stderr)
        return 2
    setup_logging(store.home, args.verbose)
    if not args.once and not acquire_lock(store):
        log.error("another LabTwin agent is already running on this computer")
        print("Another LabTwin agent is already running.", file=sys.stderr)
        return 4
    stop = threading.Event()

    def on_signal(signum, _frame):
        log.info("received signal %s, shutting down", signum)
        stop.set()

    for name in ("SIGINT", "SIGTERM", "SIGBREAK"):
        if hasattr(signal, name):
            with contextlib.suppress(ValueError, OSError):
                signal.signal(getattr(signal, name), on_signal)

    collector = Collector()
    queue = Buffer(store.buffer_path, config.buffer_max)
    try:
        remote = call("GET", f"{config.server_url}/api/agent/config", token=config.token, timeout=8, ca_file=config.ca_file or None)["data"]
        if MIN_INTERVAL <= remote["intervalSeconds"] <= MAX_INTERVAL and remote["intervalSeconds"] != config.interval_seconds:
            config.interval_seconds = remote["intervalSeconds"]
            store.save(config)
    except (ServerError, Unreachable, KeyError, TypeError):
        pass
    log.info("agent %s started: %s -> %s every %ss", __version__, config.name, config.server_url, config.interval_seconds)

    exit_code = 0
    last_reported: dict[str, float] = {}
    while not stop.is_set():
        started = time.monotonic()
        pending: tuple[str, str] | None = None
        try:
            queue.push(collector.sample())
        except Exception as exc:
            log.exception("could not collect a sample")
            pending = ("collect_failed", f"{type(exc).__name__}: {exc}")
        result = flush(config, queue, store)
        if result == "revoked":
            log.error("the server no longer accepts this device (removed or token revoked). Run 'setup --force' again.")
            exit_code = 3
            break
        if result == "retry":
            log.warning("server unreachable; %s samples are waiting on disk", queue.size())
        elif pending and time.time() - last_reported.get(pending[0], 0) > ERROR_REPORT_EVERY:
            report_error(config, *pending)
            last_reported[pending[0]] = time.time()
        if args.once:
            break
        stop.wait(max(config.interval_seconds - (time.monotonic() - started), 1))

    if exit_code == 0 and not args.once:
        flush(config, queue, store)
        with contextlib.suppress(ServerError, Unreachable):
            call("POST", f"{config.server_url}/api/agent/shutdown", token=config.token, timeout=4, ca_file=config.ca_file or None)
    if not args.once:
        store.lock_path.unlink(missing_ok=True)
    return exit_code


def cmd_once(args, store: Store) -> int:
    args.once = True
    return cmd_run(args, store)


def cmd_status(args, store: Store) -> int:
    config = store.load()
    if not config.enrolled:
        print("Not enrolled.")
        return 1
    state = store.read_state()
    print(f"Workstation: {config.name} ({config.workstation_id})")
    print(f"Server:      {config.server_url}")
    print(f"Interval:    {config.interval_seconds}s")

    def ago(t):
        return f"{int(time.time() - t)}s ago" if t else "never"

    print(f"Last successful report: {ago(state.get('last_ok'))}")
    if state.get("last_error"):
        print(f"Last error: {state['last_error']} ({ago(state.get('last_error_at'))})")
    print(f"Queued samples: {Buffer(store.buffer_path, config.buffer_max).size()}")
    try:
        call("GET", f"{config.server_url}/api/health", timeout=6, ca_file=config.ca_file or None)
        print("Server reachable: yes")
    except ServerError as exc:
        print(f"Server reachable: yes, but it reports a problem ({exc})")
    except Unreachable as exc:
        print(f"Server reachable: no ({exc})")
    print(service.status())
    return 0


def cmd_service(args, store: Store) -> int:
    action = args.action
    try:
        if action == "install":
            if not store.load().enrolled:
                print("Enroll first: labtwin-agent setup", file=sys.stderr)
                return 2
            print(service.install(store.home))
        elif action == "start":
            print(service.start())
        elif action == "stop":
            print(service.stop())
        elif action == "status":
            print(service.status())
        elif action == "uninstall":
            print(service.uninstall())
    except Exception as exc:
        print(f"Service {action} failed: {exc}", file=sys.stderr)
        return 1
    return 0


def cmd_uninstall(args, store: Store) -> int:
    print(service.uninstall())
    if args.purge:
        for name in ("config.json", "state.json", "buffer.jsonl", "agent.log", "agent.lock"):
            (store.home / name).unlink(missing_ok=True)
        print("Local settings and buffered data removed. Delete the workstation on the dashboard to revoke its token.")
    elif store.load().enrolled:
        print("Settings kept. Use --purge to remove them.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="labtwin-agent", description="LabTwin workstation monitoring agent")
    p.add_argument("--home", type=Path, default=None, help="folder for settings and the offline queue")
    p.add_argument("-v", "--verbose", action="store_true")
    p.add_argument("--version", action="version", version=__version__)
    sub = p.add_subparsers(dest="command", required=True)

    s = sub.add_parser("setup", help="enroll this computer with a LabTwin server")
    s.add_argument("--server")
    s.add_argument("--code")
    s.add_argument("--name")
    s.add_argument("--ca-file", help="PEM file of a private CA that signed the server certificate")
    s.add_argument("--allow-insecure", action="store_true")
    s.add_argument("--force", action="store_true")
    sub.add_parser("run", help="collect and report continuously")
    sub.add_parser("once", help="collect and report a single sample")
    sub.add_parser("status", help="show settings and connection state")
    sv = sub.add_parser("service", help="manage the background service / scheduled task")
    sv.add_argument("action", choices=["install", "start", "stop", "status", "uninstall"])
    u = sub.add_parser("uninstall", help="remove the background service")
    u.add_argument("--purge", action="store_true", help="also delete local settings and queued data")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    store = Store(args.home or default_home())
    handlers = {
        "setup": cmd_setup,
        "run": cmd_run,
        "once": cmd_once,
        "status": cmd_status,
        "service": cmd_service,
        "uninstall": cmd_uninstall,
    }
    args.once = False
    return handlers[args.command](args, store)
