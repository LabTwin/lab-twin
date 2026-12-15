from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from .system import IS_WINDOWS

REFRESH_SECONDS = 1800


def _run(args: list[str], timeout: int = 40):
    try:
        out = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)
    except (OSError, subprocess.SubprocessError) as exc:
        return None, str(exc), None
    try:
        data = json.loads(out.stdout) if out.stdout.strip() else None
    except ValueError:
        data = None
    return data, out.stderr or "", out.returncode


def _raw(value):
    if not isinstance(value, (int, float)):
        return 0
    # Some drives pack extra counters into the high bytes of the raw value.
    return value & 0xFFFF if value > 10_000_000 else value


def parse_drive(data: dict) -> dict | None:
    out: dict = {}
    status = data.get("smart_status")
    if isinstance(status, dict) and isinstance(status.get("passed"), bool):
        out["passed"] = status["passed"]
    model = data.get("model_name") or data.get("device", {}).get("name")
    out["drive"] = str(model) if model else None

    table = data.get("ata_smart_attributes", {}).get("table")
    if isinstance(table, list):
        values = {a.get("id"): _raw(a.get("raw", {}).get("value")) for a in table if isinstance(a, dict)}
        out["reallocated"] = values.get(5, 0)
        out["pending"] = values.get(197, 0)
        out["uncorrectable"] = max(values.get(198, 0), values.get(187, 0))
        out["crcErrors"] = values.get(199, 0)
        if 9 in values:
            out["powerOnHours"] = values[9]
    nvme = data.get("nvme_smart_health_information_log")
    if isinstance(nvme, dict):
        out["nvmePercentUsed"] = nvme.get("percentage_used")
        out["nvmeAvailableSpare"] = nvme.get("available_spare")
        out["nvmeCriticalWarning"] = nvme.get("critical_warning")
        out["uncorrectable"] = nvme.get("media_errors", 0)
        out["powerOnHours"] = nvme.get("power_on_hours")
    return out if len(out) > 2 else None


def merge(drives: list[dict]) -> dict:
    def total(key):
        return sum(d.get(key) or 0 for d in drives) if any(d.get(key) is not None for d in drives) else None

    def peak(key):
        return max((d[key] for d in drives if d.get(key) is not None), default=None)

    passed = [d["passed"] for d in drives if "passed" in d]
    spare = [d["nvmeAvailableSpare"] for d in drives if d.get("nvmeAvailableSpare") is not None]
    return {
        "status": "available",
        "passed": all(passed) if passed else None,
        "reallocated": total("reallocated"),
        "pending": total("pending"),
        "uncorrectable": total("uncorrectable"),
        "crcErrors": total("crcErrors"),
        "nvmePercentUsed": peak("nvmePercentUsed"),
        "nvmeAvailableSpare": min(spare) if spare else None,
        "nvmeCriticalWarning": peak("nvmeCriticalWarning"),
        "powerOnHours": peak("powerOnHours"),
        "drives": [d["drive"] for d in drives if d.get("drive")],
    }


def unavailable(status: str, detail: str) -> dict:
    return {"status": status, "detail": detail}


def find_smartctl() -> str | None:
    found = shutil.which("smartctl")
    if found or not IS_WINDOWS:
        return found
    for variable in ("ProgramFiles", "ProgramFiles(x86)"):
        base = os.environ.get(variable)
        candidate = Path(base) / "smartmontools" / "bin" / "smartctl.exe" if base else None
        if candidate and candidate.is_file():
            return str(candidate)
    return None


class SmartReader:
    def __init__(self):
        self.binary = find_smartctl()
        self.value: dict | None = None
        self.read_at = 0.0

    def read(self) -> tuple[dict, bool]:
        if not self.binary:
            if self.value is None:
                self.value = unavailable("unavailable", "smartctl is not installed (install smartmontools to enable disk-health data)")
                return self.value, True
            return self.value, False
        if self.read_at and time.monotonic() - self.read_at < REFRESH_SECONDS:
            return self.value, False
        self.read_at = time.monotonic()
        self.value = self._read_now()
        return self.value, True

    def _read_now(self) -> dict:
        scan, err, _ = _run([self.binary, "--scan", "-j"], 20)
        devices = (scan or {}).get("devices", [])
        if not devices:
            if "permission" in err.lower() or "denied" in err.lower():
                return unavailable("permission_denied", "smartctl needs administrator/root rights to list drives")
            return unavailable("unavailable", "smartctl found no drives (virtual machines and some RAID setups hide them)")
        drives, denied = [], False
        for device in devices[:8]:
            args = [self.binary, "-a", "-j", device["name"]]
            if device.get("type"):
                args += ["-d", device["type"]]
            data, err, _ = _run(args)
            if data is None:
                denied = denied or "permission" in err.lower() or "denied" in err.lower()
                continue
            messages = " ".join(m.get("string", "") for m in data.get("smartctl", {}).get("messages", []) if isinstance(m, dict)).lower()
            if "permission denied" in messages:
                denied = True
                continue
            parsed = parse_drive(data)
            if parsed:
                drives.append(parsed)
        if drives:
            return merge(drives)
        if denied:
            return unavailable("permission_denied", "smartctl needs administrator/root rights to read drives")
        return unavailable("sensor_error", "smartctl returned no readable SMART data")
