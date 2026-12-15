from __future__ import annotations

import platform
import subprocess
from pathlib import Path

IS_WINDOWS = platform.system() == "Windows"


def run_powershell(script: str, timeout: int = 12) -> tuple[int | None, str, str]:
    # CREATE_NO_WINDOW: helper programs must not flash a console on a user's desktop.
    flags = 0x08000000 if IS_WINDOWS else 0
    try:
        out = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            text=True,
            timeout=timeout,
            creationflags=flags,
            check=False,
        )
        return out.returncode, out.stdout.strip(), out.stderr.strip()
    except (OSError, subprocess.SubprocessError) as exc:
        return None, "", str(exc)


def read_text(path: str) -> str:
    try:
        return Path(path).read_text(errors="ignore").strip()
    except OSError:
        return ""
