from __future__ import annotations

import os
import time

import psutil

from .sensors import TempReader, battery_health, num, read_fan, sensor
from .smart import SmartReader
from .system import IS_WINDOWS

SKIP_FS = {"squashfs", "tmpfs", "devtmpfs", "overlay", "iso9660", "proc", "sysfs", "cgroup", "autofs", "ramfs"}


class Collector:
    def __init__(self):
        self.disk = self._disk_counters()
        self.net = self._net_counters()
        self.at = time.monotonic()
        self.smart = SmartReader()
        self.temp = TempReader()
        self.battery_cache: tuple[float, float | None] = (-1e9, None)
        self.system_path = (os.environ.get("SYSTEMDRIVE", "C:") + "\\") if IS_WINDOWS else "/"
        # The first call always returns 0; priming it makes the first real sample a true interval.
        psutil.cpu_percent(None)
        time.sleep(1.0)

    @staticmethod
    def _disk_counters():
        try:
            return psutil.disk_io_counters()
        except (OSError, RuntimeError):
            return None

    @staticmethod
    def _net_counters():
        try:
            return psutil.net_io_counters()
        except (OSError, RuntimeError):
            return None

    def _partitions(self) -> list[dict]:
        out = []
        try:
            parts = psutil.disk_partitions(all=False)
        except (OSError, psutil.Error):
            return out
        for part in parts:
            if part.fstype.lower() in SKIP_FS or "cdrom" in part.opts or not part.fstype:
                continue
            try:
                usage = psutil.disk_usage(part.mountpoint)
            except (OSError, PermissionError):
                continue
            out.append(
                {
                    "mount": part.mountpoint[:64],
                    "fstype": part.fstype[:16],
                    "totalBytes": usage.total,
                    "usedBytes": usage.used,
                    "freeBytes": usage.free,
                    "percent": num(usage.percent, 1),
                }
            )
            if len(out) >= 16:
                break
        return out

    def _battery(self) -> dict:
        try:
            battery = psutil.sensors_battery()
        except (OSError, AttributeError, NotImplementedError) as exc:
            return sensor("sensor_error", f"battery query failed: {exc}"[:120])
        if battery is None:
            return sensor("not_supported", "no battery detected (desktop computer)")
        now = time.monotonic()
        if now - self.battery_cache[0] > 6 * 3600:
            self.battery_cache = (now, battery_health())
        return sensor(
            "available", percent=num(battery.percent, 1), plugged=bool(battery.power_plugged), healthPercent=self.battery_cache[1]
        )

    def sample(self) -> dict:
        now = time.monotonic()
        elapsed = max(now - self.at, 1e-3)
        disk, net = self._disk_counters(), self._net_counters()

        def rate(new, old, attr):
            if new is None or old is None:
                return None
            return int(max(getattr(new, attr) - getattr(old, attr), 0) / elapsed)

        read_bps, write_bps = rate(disk, self.disk, "read_bytes"), rate(disk, self.disk, "write_bytes")
        sent_bps, recv_bps = rate(net, self.net, "bytes_sent"), rate(net, self.net, "bytes_recv")
        self.disk, self.net, self.at = disk, net, now

        vm = psutil.virtual_memory()
        swap = psutil.swap_memory()
        try:
            freq = psutil.cpu_freq()
        except (OSError, NotImplementedError, AttributeError):
            freq = None
        try:
            system_disk = num(psutil.disk_usage(self.system_path).percent, 1)
        except (OSError, PermissionError):
            system_disk = None

        sample = {
            "ts": time.time(),
            "cpu": {"percent": num(psutil.cpu_percent(None), 1), "freqMhz": num(freq.current) if freq else None},
            "ram": {"percent": num(vm.percent, 1), "usedBytes": vm.used, "availableBytes": vm.available},
            "swap": {"percent": num(swap.percent, 1) if swap.total else None, "usedBytes": swap.used, "totalBytes": swap.total},
            "disk": {"percent": system_disk, "readBps": read_bps, "writeBps": write_bps, "partitions": self._partitions()},
            "net": {"sentBps": sent_bps, "recvBps": recv_bps},
            "temperature": self.temp.read(),
            "fan": read_fan(),
            "battery": self._battery(),
            "uptimeSec": int(time.time() - psutil.boot_time()),
            "bootTime": psutil.boot_time(),
        }
        smart, refreshed = self.smart.read()
        if refreshed:
            sample["smart"] = smart
        return sample
