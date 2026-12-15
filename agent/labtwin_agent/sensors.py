from __future__ import annotations

import json
import math
import time
from pathlib import Path

import psutil

from .system import IS_WINDOWS, run_powershell


def num(value, digits: int | None = None):
    if value is None or isinstance(value, bool):
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f):
        return None
    return round(f, digits) if digits is not None else f


def sensor(status: str, detail: str | None = None, **values) -> dict:
    out = {"status": status}
    if detail:
        out["detail"] = detail
    out.update(values)
    return out


def battery_present() -> bool:
    try:
        return psutil.sensors_battery() is not None
    except (OSError, AttributeError, NotImplementedError):
        return False


MONITOR_NAMESPACES = ("root/LibreHardwareMonitor", "root/OpenHardwareMonitor")
MONITOR_HINT = "Windows does not expose CPU temperature on its own. Run LibreHardwareMonitor on this PC to enable it."
_CPU_IDENTIFIER_PREFIXES = ("/intelcpu/", "/amdcpu/", "/cpu/")
_CPU_HEADLINE_NAMES = ("package", "tctl", "tdie")


def _monitor_rows(text: str) -> list[dict]:
    try:
        parsed = json.loads(text)
    except ValueError:
        return []
    rows = parsed if isinstance(parsed, list) else [parsed]
    return [row for row in rows if isinstance(row, dict)]


def _reading(row: dict, low: float, high: float) -> float | None:
    value = num(row.get("Value"))
    return value if value is not None and low < value < high else None


def temperature_from_monitor(rows: list[dict]) -> dict | None:
    temps = []
    for row in rows:
        if str(row.get("SensorType", "")).lower() != "temperature":
            continue
        value = _reading(row, 0, 130)
        if value is not None:
            temps.append((str(row.get("Identifier", "")).lower(), str(row.get("Name", "")) or "sensor", value))
    if not temps:
        return None

    cpu = [t for t in temps if t[0].startswith(_CPU_IDENTIFIER_PREFIXES)]
    headline = [t for t in cpu if any(word in t[1].lower() for word in _CPU_HEADLINE_NAMES)]
    basis = headline or cpu or temps
    ordered = cpu + [t for t in temps if t not in cpu]
    sensors = [{"label": name[:40], "c": round(value, 1)} for _, name, value in ordered[:16]]
    return sensor("available", maxC=round(max(value for _, _, value in basis), 1), sensors=sensors)


def fan_from_monitor(rows: list[dict]) -> dict | None:
    speeds = []
    for row in rows:
        if str(row.get("SensorType", "")).lower() == "fan":
            value = _reading(row, -1, 30001)
            if value is not None:
                speeds.append(value)
    return sensor("available", rpmMax=int(max(speeds))) if speeds else None


class HardwareMonitor:
    def __init__(self, ttl: float = 60.0, absent_ttl: float = 300.0):
        self.ttl = ttl
        self.absent_ttl = absent_ttl
        self.cache: tuple[float, list[dict]] | None = None

    def rows(self) -> list[dict]:
        if self.cache:
            age = time.monotonic() - self.cache[0]
            if age < (self.ttl if self.cache[1] else self.absent_ttl):
                return self.cache[1]
        rows: list[dict] = []
        for namespace in MONITOR_NAMESPACES:
            code, out, _ = run_powershell(
                f"Get-CimInstance -Namespace {namespace} -ClassName Sensor -ErrorAction Stop | "
                "Where-Object { $_.SensorType -in 'Temperature','Fan' } | "
                "Select-Object Name,SensorType,Identifier,Value | ConvertTo-Json -Compress"
            )
            if code == 0 and out:
                rows = _monitor_rows(out)
                if rows:
                    break
        self.cache = (time.monotonic(), rows)
        return rows


monitor = HardwareMonitor()


class TempReader:
    PREFERRED = ("coretemp", "k10temp", "cpu_thermal", "zenpower", "acpitz")

    def __init__(self):
        self.cache: tuple[float, dict] | None = None

    def read(self) -> dict:
        fn = getattr(psutil, "sensors_temperatures", None)
        if fn is not None:
            try:
                groups = fn()
            except PermissionError:
                return sensor("permission_denied", "reading temperatures needs elevated rights")
            except (OSError, psutil.Error) as exc:
                return sensor("sensor_error", f"temperature query failed: {exc}"[:120])
            return self._from_groups(groups)
        if IS_WINDOWS:
            return self._windows()
        return sensor("not_supported", "this OS does not expose temperature sensors to psutil")

    def _from_groups(self, groups: dict) -> dict:
        def valid(entries):
            return [e for e in entries if e.current is not None and 0 < e.current < 130]

        if not groups:
            return sensor("unavailable", "no temperature sensors exposed (common in virtual machines)")
        picked = []
        for name in self.PREFERRED:
            picked = valid(groups.get(name, []))
            if picked:
                break
        every = [(g, e) for g, entries in groups.items() for e in valid(entries)]
        if not picked and not every:
            return sensor("unavailable", "sensors exist but report no usable temperature")
        top = max(e.current for e in picked) if picked else max(e.current for _, e in every)
        sensors = [{"label": (e.label or g)[:40], "c": round(e.current, 1)} for g, e in every[:16]]
        return sensor("available", maxC=round(top, 1), sensors=sensors)

    def _windows(self) -> dict:
        from_monitor = temperature_from_monitor(monitor.rows())
        if from_monitor:
            return from_monitor
        if self.cache and time.monotonic() - self.cache[0] < 60:
            return self.cache[1]
        code, out, err = run_powershell(
            "(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature "
            "-ErrorAction Stop | Select-Object -First 1).CurrentTemperature"
        )
        text = (err or "").lower()
        if code == 0 and out:
            try:
                celsius = float(out) / 10 - 273.15
                result = (
                    sensor("available", maxC=round(celsius, 1), sensors=[{"label": "ACPI thermal zone", "c": round(celsius, 1)}])
                    if 0 < celsius < 130
                    else sensor("sensor_error", "firmware reported an implausible temperature")
                )
            except ValueError:
                result = sensor("sensor_error", "could not parse the WMI temperature")
        elif "access" in text and "denied" in text:
            result = sensor("permission_denied", "run the agent as administrator to read temperatures")
        else:
            result = sensor("not_supported", MONITOR_HINT)
        self.cache = (time.monotonic(), result)
        return result


def read_fan() -> dict:
    fn = getattr(psutil, "sensors_fans", None)
    if fn is None:
        if IS_WINDOWS:
            return fan_from_monitor(monitor.rows()) or sensor(
                "not_supported", "Windows does not expose fan speed. LibreHardwareMonitor can provide it."
            )
        return sensor("not_supported", "fan speed is not exposed on this OS")
    try:
        fans = fn()
    except PermissionError:
        return sensor("permission_denied", "reading fans needs elevated rights")
    except (OSError, psutil.Error) as exc:
        return sensor("sensor_error", f"fan query failed: {exc}"[:120])
    rpm = [f.current for group in fans.values() for f in group if f.current is not None]
    if not rpm:
        return sensor("unavailable", "no fan sensors exposed")
    return sensor("available", rpmMax=int(max(rpm)))


def battery_health() -> float | None:
    try:
        if IS_WINDOWS:
            _, out, _ = run_powershell(
                "$f=(Get-CimInstance -Namespace root/wmi -ClassName BatteryFullChargedCapacity -ErrorAction Stop).FullChargedCapacity;"
                '$d=(Get-CimInstance -Namespace root/wmi -ClassName BatteryStaticData -ErrorAction Stop).DesignedCapacity;"$f $d"'
            )
            full, design = (float(x) for x in out.split()[:2])
        else:
            base = next(Path("/sys/class/power_supply").glob("BAT*"))

            def read(*names):
                return next(float((base / n).read_text()) for n in names if (base / n).is_file())

            full = read("energy_full", "charge_full")
            design = read("energy_full_design", "charge_full_design")
        return round(min(full / design * 100, 120), 1) if design > 0 else None
    except (OSError, ValueError, StopIteration, TypeError):
        return None
