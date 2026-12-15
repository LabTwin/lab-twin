from __future__ import annotations

import contextlib
import hashlib
import platform
import re
import socket
import uuid
from pathlib import Path

import psutil

from .sensors import battery_present
from .system import IS_WINDOWS, read_text, run_powershell


def machine_uid() -> str:
    raw = ""
    if IS_WINDOWS:
        _, out, _ = run_powershell("(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography').MachineGuid")
        raw = out
    else:
        raw = read_text("/etc/machine-id") or read_text("/var/lib/dbus/machine-id")
    raw = raw or f"{uuid.getnode():x}-{socket.gethostname()}"
    return hashlib.sha256(("labtwin:" + raw).encode()).hexdigest()[:32]


def cpu_model() -> str:
    if IS_WINDOWS:
        _, name, _ = run_powershell("(Get-CimInstance Win32_Processor | Select-Object -First 1).Name")
        if name:
            return re.sub(r"\s+", " ", name)[:100]
    else:
        for line in read_text("/proc/cpuinfo").splitlines():
            if line.lower().startswith(("model name", "hardware", "cpu model")):
                return re.sub(r"\s+", " ", line.split(":", 1)[1].strip())[:100]
    return (platform.processor() or platform.machine())[:100]


def os_label() -> str:
    if IS_WINDOWS:
        try:
            build = int(platform.version().split(".")[-1])
        except ValueError:
            build = 0
        return "Windows 11" if build >= 22000 else f"Windows {platform.release()}"
    for line in read_text("/etc/os-release").splitlines():
        if line.startswith("PRETTY_NAME="):
            return line.split("=", 1)[1].strip().strip('"')[:60]
    return f"{platform.system()} {platform.release()}"[:60]


def _vendor_model() -> tuple[str | None, str | None]:
    if IS_WINDOWS:
        _, out, _ = run_powershell('$c=Get-CimInstance Win32_ComputerSystem; "$($c.Manufacturer)|$($c.Model)"')
        if "|" in out:
            a, b = out.split("|", 1)
            return a.strip() or None, b.strip() or None
        return None, None
    return read_text("/sys/class/dmi/id/sys_vendor") or None, read_text("/sys/class/dmi/id/product_name") or None


def _disk_models() -> list[str]:
    if IS_WINDOWS:
        _, out, _ = run_powershell("(Get-CimInstance Win32_DiskDrive).Model")
        return [ln.strip() for ln in out.splitlines() if ln.strip()][:8]
    models = []
    for entry in sorted(Path("/sys/block").glob("*")) if Path("/sys/block").is_dir() else []:
        if entry.name.startswith(("loop", "ram", "zram", "dm-", "sr")):
            continue
        model = read_text(str(entry / "device" / "model"))
        if model:
            models.append(model[:80])
    return models[:8]


def _interfaces() -> list[dict]:
    out = []
    try:
        stats = psutil.net_if_stats()
        addrs = psutil.net_if_addrs()
    except (OSError, psutil.Error):
        return out
    for name, st in stats.items():
        if name.lower().startswith(("lo", "loopback")):
            continue
        mac = next((a.address for a in addrs.get(name, []) if getattr(a.family, "name", "") in ("AF_LINK", "AF_PACKET")), None)
        out.append({"name": name[:40], "isUp": bool(st.isup), "speedMbps": st.speed or None, "mac": mac})
    return out[:12]


def hardware_info() -> dict:
    freq = None
    with contextlib.suppress(OSError, NotImplementedError, AttributeError):
        freq = psutil.cpu_freq()
    vendor, model = _vendor_model()
    return {
        "hostname": socket.gethostname(),
        "os": os_label(),
        "osVersion": platform.version()[:120],
        "arch": platform.machine(),
        "cpuModel": cpu_model(),
        "physicalCores": psutil.cpu_count(logical=False),
        "logicalCores": psutil.cpu_count(logical=True),
        "cpuMaxMhz": int(freq.max) if freq and freq.max else None,
        "ramTotalBytes": psutil.virtual_memory().total,
        "isLaptop": battery_present(),
        "manufacturer": vendor,
        "model": model,
        "disks": _disk_models(),
        "interfaces": _interfaces(),
    }
