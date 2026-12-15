from __future__ import annotations

import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from xml.sax.saxutils import escape

from .config import bundle_dir, is_elevated

TASK_NAME = "LabTwinAgent"
UNIT_NAME = "labtwin-agent.service"


def run_command(home: Path) -> list[str]:
    if getattr(sys, "frozen", False):
        return [sys.executable, "--home", str(home), "run"]
    python = Path(sys.executable)
    if platform.system() == "Windows":
        quiet = python.with_name("pythonw.exe")
        python = quiet if quiet.is_file() else python
    return [str(python), str(bundle_dir() / "run_agent.py"), "--home", str(home), "run"]


def _quote(parts: list[str]) -> str:
    return " ".join(f'"{p}"' if " " in p else p for p in parts)


def task_xml(command: list[str], at_boot: bool) -> str:
    trigger = "<BootTrigger><Enabled>true</Enabled></BootTrigger>" if at_boot else "<LogonTrigger><Enabled>true</Enabled></LogonTrigger>"
    principal = (
        "<UserId>S-1-5-18</UserId><RunLevel>HighestAvailable</RunLevel>"
        if at_boot
        else "<LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel>"
    )
    args = _quote(command[1:])
    return f"""<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.4" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>LabTwin workstation monitoring agent</Description></RegistrationInfo>
  <Triggers>{trigger}</Triggers>
  <Principals><Principal id="Author">{principal}</Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Hidden>true</Hidden>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <RestartOnFailure><Interval>PT1M</Interval><Count>999</Count></RestartOnFailure>
  </Settings>
  <Actions Context="Author"><Exec><Command>{escape(command[0])}</Command><Arguments>{escape(args)}</Arguments></Exec></Actions>
</Task>
"""


def unit_text(command: list[str], root: bool) -> str:
    hardening = "NoNewPrivileges=yes\nProtectSystem=full\n" if root else ""
    return (
        "[Unit]\nDescription=LabTwin workstation monitoring agent\nAfter=network-online.target\nWants=network-online.target\n\n"
        f"[Service]\nExecStart={_quote(command)}\nRestart=always\nRestartSec=15\nRestartPreventExitStatus=3\n{hardening}\n"
        f"[Install]\nWantedBy={'multi-user.target' if root else 'default.target'}\n"
    )


def _systemctl(root: bool, *args: str, check: bool = False):
    base = ["systemctl"] + ([] if root else ["--user"])
    return subprocess.run(base + list(args), check=check, capture_output=True, text=True)


def _unit_path(root: bool) -> Path:
    return (Path("/etc/systemd/system") if root else Path.home() / ".config/systemd/user") / UNIT_NAME


def install(home: Path) -> str:
    system = platform.system()
    command = run_command(home)
    if system == "Windows":
        at_boot = is_elevated()
        xml_path = Path(tempfile.gettempdir()) / "labtwin-task.xml"
        xml_path.write_text(task_xml(command, at_boot), encoding="utf-16")
        try:
            subprocess.run(
                ["schtasks", "/Create", "/F", "/TN", TASK_NAME, "/XML", str(xml_path)], check=True, capture_output=True, text=True
            )
        except subprocess.CalledProcessError as exc:
            raise RuntimeError((exc.stderr or exc.stdout or str(exc)).strip()) from exc
        finally:
            xml_path.unlink(missing_ok=True)
        subprocess.run(["schtasks", "/Run", "/TN", TASK_NAME], capture_output=True)
        return (
            f"Scheduled task '{TASK_NAME}' installed: starts with Windows (runs as SYSTEM)."
            if at_boot
            else f"Scheduled task '{TASK_NAME}' installed: starts when you sign in. Run as administrator for boot-time start and full sensor access."
        )
    if system == "Linux":
        if not shutil.which("systemctl"):
            raise RuntimeError("systemd was not found. Start the agent from your init system or a cron @reboot entry.")
        root = is_elevated()
        path = _unit_path(root)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(unit_text(command, root))
        _systemctl(root, "daemon-reload", check=True)
        _systemctl(root, "enable", "--now", UNIT_NAME, check=True)
        extra = "" if root else " To start it at boot without logging in: sudo loginctl enable-linger $USER"
        return f"systemd {'system' if root else 'user'} service installed and started.{extra}"
    raise RuntimeError(f"Automatic start is not supported on {system}. Run 'labtwin-agent run' manually.")


def start() -> str:
    if platform.system() == "Windows":
        r = subprocess.run(["schtasks", "/Run", "/TN", TASK_NAME], capture_output=True, text=True)
        return "Started." if r.returncode == 0 else f"Could not start: {(r.stderr or r.stdout).strip()}"
    root = is_elevated()
    r = _systemctl(root, "start", UNIT_NAME)
    return "Started." if r.returncode == 0 else f"Could not start: {r.stderr.strip()}"


def stop() -> str:
    if platform.system() == "Windows":
        r = subprocess.run(["schtasks", "/End", "/TN", TASK_NAME], capture_output=True, text=True)
        return "Stopped." if r.returncode == 0 else f"Could not stop: {(r.stderr or r.stdout).strip()}"
    r = _systemctl(is_elevated(), "stop", UNIT_NAME)
    return "Stopped." if r.returncode == 0 else f"Could not stop: {r.stderr.strip()}"


def status() -> str:
    if platform.system() == "Windows":
        r = subprocess.run(["schtasks", "/Query", "/TN", TASK_NAME, "/FO", "LIST"], capture_output=True, text=True)
        return r.stdout.strip() if r.returncode == 0 else "Scheduled task is not installed."
    r = _systemctl(is_elevated(), "is-active", UNIT_NAME)
    return f"systemd service: {r.stdout.strip() or 'not installed'}"


def uninstall() -> str:
    system = platform.system()
    if system == "Windows":
        subprocess.run(["schtasks", "/End", "/TN", TASK_NAME], capture_output=True)
        subprocess.run(["schtasks", "/Delete", "/F", "/TN", TASK_NAME], capture_output=True)
        return "Scheduled task removed."
    if system == "Linux" and shutil.which("systemctl"):
        root = is_elevated()
        _systemctl(root, "disable", "--now", UNIT_NAME)
        _unit_path(root).unlink(missing_ok=True)
        _systemctl(root, "daemon-reload")
        return "systemd service removed."
    return "Nothing to remove."
