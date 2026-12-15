from __future__ import annotations

import contextlib
import json
import os
import platform
import re
import sys
from dataclasses import asdict, dataclass, fields
from pathlib import Path

MIN_INTERVAL = 10
MAX_INTERVAL = 3600


def is_elevated() -> bool:
    if platform.system() == "Windows":
        try:
            import ctypes

            return bool(ctypes.windll.shell32.IsUserAnAdmin())
        except Exception:
            return False
    return hasattr(os, "geteuid") and os.geteuid() == 0


def default_home() -> Path:
    override = os.environ.get("LABTWIN_AGENT_HOME")
    if override:
        return Path(override)
    if platform.system() == "Windows":
        base = os.environ.get("PROGRAMDATA") if is_elevated() else os.environ.get("LOCALAPPDATA")
        return Path(base or Path.home()) / "LabTwinAgent"
    if is_elevated():
        return Path("/var/lib/labtwin-agent")
    return Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config")) / "labtwin-agent"


def parse_interval(text: str) -> int:
    match = re.fullmatch(r"\s*(\d+)\s*([smh]?)\s*", str(text).lower())
    if not match:
        raise ValueError("Use a number of seconds, or something like 90s, 5m or 1h.")
    value = int(match.group(1)) * {"": 1, "s": 1, "m": 60, "h": 3600}[match.group(2)]
    if not MIN_INTERVAL <= value <= MAX_INTERVAL:
        raise ValueError(f"Interval must be between {MIN_INTERVAL} seconds and {MAX_INTERVAL // 60} minutes.")
    return value


@dataclass
class AgentConfig:
    server_url: str = ""
    workstation_id: str = ""
    token: str = ""
    name: str = ""
    lab: str = ""
    interval_seconds: int = 60
    allow_insecure: bool = False
    ca_file: str = ""
    buffer_max: int = 4000

    @property
    def enrolled(self) -> bool:
        return bool(self.server_url and self.token)


class Store:
    def __init__(self, home: Path):
        self.home = home
        self.config_path = home / "config.json"
        self.state_path = home / "state.json"
        self.buffer_path = home / "buffer.jsonl"
        self.lock_path = home / "agent.lock"
        self.log_path = home / "agent.log"

    def load(self) -> AgentConfig:
        if not self.config_path.is_file():
            return AgentConfig()
        raw = json.loads(self.config_path.read_text(encoding="utf-8"))
        known = {f.name for f in fields(AgentConfig)}
        return AgentConfig(**{k: v for k, v in raw.items() if k in known})

    def save(self, config: AgentConfig) -> None:
        self.home.mkdir(parents=True, exist_ok=True)
        staged = self.config_path.with_suffix(".tmp")
        # 0600 from the first byte because the token is a credential; write-then-rename survives a power cut.
        descriptor = os.open(staged, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            handle.write(json.dumps(asdict(config), indent=2))
        os.replace(staged, self.config_path)

    def write_state(self, **values) -> None:
        current = self.read_state()
        current.update(values)
        with contextlib.suppress(OSError):
            self.state_path.write_text(json.dumps(current), encoding="utf-8")

    def read_state(self) -> dict:
        try:
            return json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}


def bundle_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent
