import json
import os
import signal
import stat
import subprocess
import sys
import tempfile
import time
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2] / "agent"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).parent))

import contextlib

import psutil
from labtwin_agent import client, sensors, service, smart
from labtwin_agent.buffer import Buffer
from labtwin_agent.collector import Collector
from labtwin_agent.config import Store, parse_interval
from labtwin_agent.hardware import hardware_info, machine_uid
from labtwin_agent.main import main
from labtwin_agent.runtime import acquire_lock
from labtwin_agent.sensors import num
from mock_server import Server

STATUSES = {"available", "unavailable", "permission_denied", "sensor_error", "not_supported"}


class BufferTests(unittest.TestCase):
    def test_fifo_limit_and_corruption(self):
        with tempfile.TemporaryDirectory() as d:
            b = Buffer(Path(d) / "q.jsonl", limit=5)
            for i in range(8):
                b.push({"i": i})
            self.assertEqual(b.size(), 5)
            self.assertEqual([s["i"] for s in b.peek(10)], [3, 4, 5, 6, 7])
            b.drop(2)
            self.assertEqual([s["i"] for s in b.peek(10)], [5, 6, 7])
            with (Path(d) / "q.jsonl").open("a") as fh:
                fh.write("{broken\n")
            self.assertEqual([s["i"] for s in Buffer(Path(d) / "q.jsonl", 5).peek(10)], [5, 6, 7])

    def test_survives_restart_and_uses_no_database(self):
        with tempfile.TemporaryDirectory() as d:
            Buffer(Path(d) / "q.jsonl").push({"a": 1})
            self.assertEqual(Buffer(Path(d) / "q.jsonl").size(), 1)
            self.assertEqual(sorted(p.suffix for p in Path(d).iterdir()), [".jsonl"])
        src = (ROOT / "labtwin_agent" / "buffer.py").read_text()
        self.assertNotIn("sqlite", src.lower())


class CollectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.collector = Collector()
        cls.sample = cls.collector.sample()

    def test_json_safe_and_real(self):
        json.dumps(self.sample, allow_nan=False)
        self.assertTrue(0 <= self.sample["cpu"]["percent"] <= 100)
        self.assertAlmostEqual(self.sample["ram"]["percent"], psutil.virtual_memory().percent, delta=10)
        self.assertAlmostEqual(self.sample["uptimeSec"], time.time() - psutil.boot_time(), delta=5)
        self.assertGreaterEqual(self.sample["ram"]["usedBytes"], 0)

    def test_disk_matches_os(self):
        real = psutil.disk_usage("/").percent if os.name != "nt" else psutil.disk_usage("C:\\").percent
        self.assertAlmostEqual(self.sample["disk"]["percent"], real, delta=2)
        for p in self.sample["disk"]["partitions"]:
            self.assertGreater(p["totalBytes"], 0)

    def test_sensor_statuses_are_from_the_allowed_set_and_never_invented(self):
        for key in ("temperature", "fan", "battery"):
            block = self.sample[key]
            self.assertIn(block["status"], STATUSES, key)
            if block["status"] != "available":
                self.assertFalse({"maxC", "rpmMax", "percent"} & set(block), f"{key} carries a value although {block['status']}")
        self.assertIn(self.sample["smart"]["status"], STATUSES)

    def test_hardware_and_stable_device_id(self):
        hw = hardware_info()
        self.assertTrue(hw["hostname"] and hw["os"] and hw["cpuModel"])
        self.assertEqual(hw["logicalCores"], psutil.cpu_count(logical=True))
        self.assertEqual(machine_uid(), machine_uid())
        self.assertEqual(len(machine_uid()), 32)

    def test_num_helper(self):
        self.assertIsNone(num(float("nan")))
        self.assertIsNone(num(float("inf")))
        self.assertIsNone(num(None))
        self.assertEqual(num("3.14159", 2), 3.14)


class SmartParsingTests(unittest.TestCase):
    ATA = {
        "model_name": "TestDisk 1TB",
        "smart_status": {"passed": True},
        "ata_smart_attributes": {
            "table": [{"id": 5, "raw": {"value": 3}}, {"id": 197, "raw": {"value": 0}}, {"id": 9, "raw": {"value": 1234}}]
        },
    }
    NVME = {
        "model_name": "TestNVMe",
        "smart_status": {"passed": True},
        "nvme_smart_health_information_log": {
            "percentage_used": 12,
            "available_spare": 100,
            "critical_warning": 0,
            "media_errors": 0,
            "power_on_hours": 99,
        },
    }

    def test_ata_and_nvme_merge(self):
        merged = smart.merge([smart.parse_drive(self.ATA), smart.parse_drive(self.NVME)])
        self.assertEqual(merged["status"], "available")
        self.assertEqual(merged["reallocated"], 3)
        self.assertEqual(merged["nvmePercentUsed"], 12)
        self.assertTrue(merged["passed"])
        self.assertEqual(len(merged["drives"]), 2)

    def test_failing_drive(self):
        bad = dict(self.ATA, smart_status={"passed": False})
        self.assertFalse(smart.merge([smart.parse_drive(bad)])["passed"])

    def test_unreadable_returns_none(self):
        self.assertIsNone(smart.parse_drive({}))

    def test_missing_smartctl_reports_unavailable_not_fake_data(self):
        reader = smart.SmartReader()
        reader.binary = None
        block, refreshed = reader.read()
        self.assertEqual(block["status"], "unavailable")
        self.assertTrue(refreshed)
        self.assertEqual(reader.read()[1], False)


class ConfigClientServiceTests(unittest.TestCase):
    def test_interval_parsing(self):
        self.assertEqual(parse_interval("30"), 30)
        self.assertEqual(parse_interval("5m"), 300)
        for bad in ("5", "abc", "2h"):
            with self.assertRaises(ValueError):
                parse_interval(bad)

    def test_server_url_rules(self):
        self.assertEqual(client.check_server_url("http://127.0.0.1:5000/", False), "http://127.0.0.1:5000")
        self.assertEqual(client.check_server_url("https://labtwin.example.edu", False), "https://labtwin.example.edu")
        with self.assertRaises(ValueError):
            client.check_server_url("ftp://x", False)
        with self.assertRaises(ValueError):
            client.check_server_url("http://8.8.8.8", False)

    def test_windows_task_xml_is_well_formed_and_survives_battery(self):
        cmd = [r"C:\Program Files\LabTwinAgent\labtwin-agent.exe", "--home", r"C:\ProgramData\LabTwinAgent", "run"]
        for at_boot in (True, False):
            root = ET.fromstring(service.task_xml(cmd, at_boot).replace('encoding="UTF-16"', ""))
            ns = {"t": "http://schemas.microsoft.com/windows/2004/02/mit/task"}
            self.assertEqual(root.find(".//t:DisallowStartIfOnBatteries", ns).text, "false")
            self.assertEqual(root.find(".//t:Command", ns).text, cmd[0])
            self.assertIn("run", root.find(".//t:Arguments", ns).text)
            self.assertEqual(root.find(".//t:BootTrigger", ns) is not None, at_boot)

    def test_systemd_unit(self):
        text = service.unit_text(["/opt/labtwin/labtwin-agent", "--home", "/var/lib/labtwin-agent", "run"], True)
        self.assertIn("Restart=always", text)
        self.assertIn("RestartPreventExitStatus=3", text)
        self.assertIn("WantedBy=multi-user.target", text)
        self.assertIn("ExecStart=/opt/labtwin/labtwin-agent --home /var/lib/labtwin-agent run", text)


INTEL_ROWS = [
    {"Name": "CPU Package", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/16", "Value": 61.0},
    {"Name": "CPU Core #1", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/0", "Value": 58.0},
    {"Name": "CPU Core #2", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/1", "Value": 60.0},
    {"Name": "GPU Core", "SensorType": "Temperature", "Identifier": "/gpu-nvidia/0/temperature/0", "Value": 74.0},
    {"Name": "Temperature", "SensorType": "Temperature", "Identifier": "/nvme/0/temperature/0", "Value": 38.0},
    {"Name": "Fan #1", "SensorType": "Fan", "Identifier": "/lpc/nct6798d/0/fan/0", "Value": 1450.0},
    {"Name": "Fan #2", "SensorType": "Fan", "Identifier": "/lpc/nct6798d/0/fan/1", "Value": 0.0},
    {"Name": "CPU Total", "SensorType": "Load", "Identifier": "/intelcpu/0/load/0", "Value": 12.0},
]
AMD_ROWS = [
    {"Name": "Core (Tctl/Tdie)", "SensorType": "Temperature", "Identifier": "/amdcpu/0/temperature/2", "Value": 55.5},
    {"Name": "CCD1 (Tdie)", "SensorType": "Temperature", "Identifier": "/amdcpu/0/temperature/3", "Value": 52.0},
]


class WindowsSensorTests(unittest.TestCase):
    def test_cpu_package_is_the_headline_temperature_and_all_sensors_are_listed(self):
        reading = sensors.temperature_from_monitor(INTEL_ROWS)
        self.assertEqual(reading["status"], "available")
        self.assertEqual(reading["maxC"], 61.0)
        labels = [s["label"] for s in reading["sensors"]]
        self.assertEqual(labels[:3], ["CPU Package", "CPU Core #1", "CPU Core #2"])
        self.assertIn("GPU Core", labels)
        self.assertNotIn("CPU Total", labels)

    def test_amd_tctl_tdie_is_recognised(self):
        self.assertEqual(sensors.temperature_from_monitor(AMD_ROWS)["maxC"], 55.5)

    def test_without_cpu_sensors_the_hottest_available_sensor_is_used(self):
        rows = [r for r in INTEL_ROWS if "cpu" not in r["Identifier"]]
        self.assertEqual(sensors.temperature_from_monitor(rows)["maxC"], 74.0)

    def test_implausible_and_missing_values_are_ignored_not_invented(self):
        rows = [
            {"Name": "A", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/0", "Value": None},
            {"Name": "B", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/1", "Value": 0},
            {"Name": "C", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/2", "Value": 250},
            {"Name": "D", "SensorType": "Temperature", "Identifier": "/intelcpu/0/temperature/3", "Value": "hot"},
        ]
        self.assertIsNone(sensors.temperature_from_monitor(rows))
        self.assertIsNone(sensors.fan_from_monitor(rows))

    def test_fan_speed_is_the_fastest_fan_and_absent_without_fans(self):
        self.assertEqual(sensors.fan_from_monitor(INTEL_ROWS), {"status": "available", "rpmMax": 1450})
        self.assertIsNone(sensors.fan_from_monitor(AMD_ROWS))

    def test_powershell_returns_a_bare_object_for_a_single_sensor(self):
        one = json.dumps(AMD_ROWS[0])
        self.assertEqual(sensors._monitor_rows(one), [AMD_ROWS[0]])
        self.assertEqual(sensors._monitor_rows("not json"), [])

    def _reader(self, responses):
        calls = []

        def fake(script, timeout=12):
            calls.append(script)
            return responses(script)

        patch = mock.patch.object(sensors, "run_powershell", fake)
        patch.start()
        self.addCleanup(patch.stop)
        self.addCleanup(setattr, sensors, "monitor", sensors.monitor)
        sensors.monitor = sensors.HardwareMonitor()
        return sensors.TempReader(), calls

    def test_windows_prefers_the_hardware_monitor_over_the_acpi_zone(self):
        reader, calls = self._reader(lambda script: (0, json.dumps(INTEL_ROWS), "") if "LibreHardwareMonitor" in script else (1, "", "x"))
        self.assertEqual(reader._windows()["maxC"], 61.0)
        reader._windows()
        self.assertEqual(len(calls), 1, "the second read comes from the cache")
        self.assertFalse(any("MSAcpi" in c for c in calls))

    def test_windows_falls_back_to_acpi_when_the_monitor_is_not_running(self):
        def responses(script):
            if "MSAcpi" in script:
                return 0, "3231", ""
            return 1, "", "Invalid namespace"

        reader, _ = self._reader(responses)
        reading = reader._windows()
        self.assertEqual(reading["status"], "available")
        self.assertAlmostEqual(reading["maxC"], 50.0, places=1)
        self.assertEqual(reading["sensors"][0]["label"], "ACPI thermal zone")

    def test_windows_says_how_to_get_a_reading_when_nothing_is_available(self):
        reader, _ = self._reader(lambda script: (1, "", "Not supported"))
        reading = reader._windows()
        self.assertEqual(reading["status"], "not_supported")
        self.assertIn("LibreHardwareMonitor", reading["detail"])
        self.assertNotIn("maxC", reading)

    def test_missing_monitor_is_not_re_queried_every_sample(self):
        reader, calls = self._reader(lambda script: (1, "", "Not supported"))
        reader._windows()
        first = len(calls)
        reader._windows()
        self.assertEqual(len(calls), first)


class SmartctlDiscoveryTests(unittest.TestCase):
    def test_windows_install_folder_is_searched_when_smartctl_is_not_on_path(self):
        with tempfile.TemporaryDirectory() as program_files:
            binary = Path(program_files) / "smartmontools" / "bin" / "smartctl.exe"
            binary.parent.mkdir(parents=True)
            binary.write_text("")
            with (
                mock.patch.object(smart, "IS_WINDOWS", True),
                mock.patch.object(smart.shutil, "which", return_value=None),
                mock.patch.dict(os.environ, {"ProgramFiles": program_files}),
            ):
                self.assertEqual(smart.find_smartctl(), str(binary))

    def test_nothing_is_invented_when_smartctl_is_not_installed(self):
        missing = {"ProgramFiles": "/nonexistent", "ProgramFiles(x86)": "/nonexistent"}
        with (
            mock.patch.object(smart, "IS_WINDOWS", True),
            mock.patch.object(smart.shutil, "which", return_value=None),
            mock.patch.dict(os.environ, missing),
        ):
            self.assertIsNone(smart.find_smartctl())


class RedirectTests(unittest.TestCase):
    def test_a_redirect_is_refused_and_the_token_is_never_forwarded(self):
        server = Server().start()
        try:
            with self.assertRaises(client.ServerError) as caught:
                client.call("GET", f"{server.url}/api/moved", token="ltd_secret_token")
            self.assertEqual(caught.exception.status, 302)
            self.assertIn("redirected", str(caught.exception))
            self.assertEqual(server.state.moved_calls, 1)
            self.assertEqual(server.state.config_calls_with_token, 0)
        finally:
            server.stop()


class LockTests(unittest.TestCase):
    def hold(self, *extra):
        return subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)", *extra])

    def test_a_recycled_pid_of_an_unrelated_program_does_not_block_start(self):
        with tempfile.TemporaryDirectory() as d:
            store = Store(Path(d))
            other = self.hold()
            try:
                store.lock_path.write_text(str(other.pid))
                self.assertTrue(acquire_lock(store))
            finally:
                other.kill()
                other.wait()

    def test_a_running_agent_keeps_its_lock(self):
        with tempfile.TemporaryDirectory() as d:
            store = Store(Path(d))
            agent = self.hold("labtwin-agent")
            try:
                store.lock_path.write_text(str(agent.pid))
                self.assertFalse(acquire_lock(store))
            finally:
                agent.kill()
                agent.wait()


class EndToEndTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.server = Server().start()

    def tearDown(self):
        with contextlib.suppress(Exception):
            self.server.stop()
        self.tmp.cleanup()

    def cli(self, *args):
        return main(["--home", str(self.home), *args])

    def enroll(self):
        return self.cli("setup", "--server", self.server.url, "--code", "GOOD-CODE", "--name", "Test PC")

    def test_enrollment_stores_credentials_and_sends_hardware(self):
        self.assertEqual(self.enroll(), 0)
        cfg = json.loads((self.home / "config.json").read_text())
        self.assertEqual(cfg["workstation_id"], "WS-TEST0001")
        self.assertEqual(cfg["token"], "ltd_testtoken")
        call = self.server.state.enroll_calls[0]
        self.assertEqual(call["deviceUid"], machine_uid())
        self.assertEqual(call["hardware"]["hostname"], hardware_info()["hostname"])

    @unittest.skipIf(os.name == "nt", "POSIX permissions")
    def test_credentials_are_private_and_written_atomically(self):
        self.enroll()
        mode = stat.S_IMODE((self.home / "config.json").stat().st_mode)
        self.assertEqual(mode, 0o600)
        self.assertEqual([p.name for p in self.home.iterdir() if p.suffix == ".tmp"], [])

    def test_rejected_batch_is_dropped_and_reported_to_the_dashboard(self):
        self.enroll()
        self.server.state.reject_telemetry = 422
        self.assertEqual(self.cli("once"), 0)
        self.assertEqual(Buffer(self.home / "buffer.jsonl").size(), 0)
        self.assertEqual(self.server.state.errors[0]["code"], "batch_rejected")
        self.assertIn("422", self.server.state.errors[0]["message"])

    def test_bad_code_is_refused(self):
        self.assertEqual(self.cli("setup", "--server", self.server.url, "--code", "WRONG"), 1)
        self.assertFalse((self.home / "config.json").exists())

    def test_once_sends_real_telemetry(self):
        self.enroll()
        self.assertEqual(self.cli("once"), 0)
        batch = self.server.state.batches[0]
        self.assertEqual(len(batch), 1)
        self.assertIn("cpu", batch[0])
        self.assertEqual(Buffer(self.home / "buffer.jsonl").size(), 0)

    def test_outage_buffers_then_resyncs_in_order(self):
        self.enroll()
        port = self.server.port
        self.server.stop()
        for _ in range(3):
            self.assertEqual(self.cli("once"), 0)
        self.assertEqual(Buffer(self.home / "buffer.jsonl").size(), 3)
        revived = Server(port).start()
        revived.state.token = "ltd_testtoken"
        self.server = revived
        self.assertEqual(self.cli("once"), 0)
        sent = [s for batch in revived.state.batches for s in batch]
        self.assertEqual(len(sent), 4)
        stamps = [s["ts"] for s in sent]
        self.assertEqual(stamps, sorted(stamps))
        self.assertEqual(Buffer(self.home / "buffer.jsonl").size(), 0)

    def test_server_error_keeps_data_and_revoked_token_exits_3(self):
        self.enroll()
        self.server.state.fail_status = 500
        self.cli("once")
        self.assertEqual(Buffer(self.home / "buffer.jsonl").size(), 1)
        self.server.state.fail_status = None
        self.server.state.revoked = True
        self.assertEqual(self.cli("once"), 3)

    def test_interval_follows_the_server(self):
        self.enroll()
        self.server.state.interval = 120
        self.cli("once")
        self.assertEqual(json.loads((self.home / "config.json").read_text())["interval_seconds"], 120)

    def test_background_run_reports_shutdown_and_blocks_second_instance(self):
        self.enroll()
        cfg = json.loads((self.home / "config.json").read_text())
        cfg["interval_seconds"] = 1
        (self.home / "config.json").write_text(json.dumps(cfg))
        self.server.state.interval = 1
        env = dict(os.environ, PYTHONPATH=str(ROOT))
        proc = subprocess.Popen(
            [sys.executable, str(ROOT / "run_agent.py"), "--home", str(self.home), "run"],
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            deadline = time.time() + 20
            while time.time() < deadline and sum(len(b) for b in self.server.state.batches) < 3:
                time.sleep(0.3)
            self.assertGreaterEqual(sum(len(b) for b in self.server.state.batches), 3, "agent did not report continuously")
            second = subprocess.run(
                [sys.executable, str(ROOT / "run_agent.py"), "--home", str(self.home), "run"],
                env=env,
                capture_output=True,
                text=True,
                timeout=30,
            )
            self.assertEqual(second.returncode, 4)
            proc.send_signal(signal.SIGTERM)
            proc.wait(timeout=15)
        finally:
            if proc.poll() is None:
                proc.kill()
        self.assertEqual(self.server.state.shutdowns, 1)
        self.assertFalse((self.home / "agent.lock").exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
