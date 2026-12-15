from __future__ import annotations

import importlib.util
import platform
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
IS_WINDOWS = platform.system() == "Windows"
EXE_NAME = "labtwin-agent.exe" if IS_WINDOWS else "labtwin-agent"
TARGET = f"{platform.system().lower()}-{platform.machine().lower()}"


def main() -> int:
    if importlib.util.find_spec("PyInstaller") is None:
        print("PyInstaller is not installed. Run: pip install -r requirements-build.txt", file=sys.stderr)
        return 1

    build_dir, dist_dir = HERE / "build", HERE / "dist"
    subprocess.run(
        [
            sys.executable,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--clean",
            "--onefile",
            "--name",
            "labtwin-agent",
            "--paths",
            str(HERE),
            "--collect-submodules",
            "labtwin_agent",
            "--distpath",
            str(dist_dir / "_pyi"),
            "--workpath",
            str(build_dir),
            "--specpath",
            str(build_dir),
            str(HERE / "run_agent.py"),
        ],
        check=True,
        cwd=HERE,
    )

    exe = dist_dir / "_pyi" / EXE_NAME
    if not exe.is_file():
        print(f"Build finished but {exe} was not found.", file=sys.stderr)
        return 1

    probe = subprocess.run([str(exe), "--version"], capture_output=True, text=True, timeout=120)
    if probe.returncode != 0:
        print(f"The built executable failed to start:\n{probe.stderr}", file=sys.stderr)
        return 1
    print(f"Executable OK, version {probe.stdout.strip()}")

    package = dist_dir / f"labtwin-agent-{TARGET}"
    if package.exists():
        shutil.rmtree(package)
    package.mkdir(parents=True)
    shutil.copy2(exe, package / EXE_NAME)
    installers = HERE / "installers" / ("windows" if IS_WINDOWS else "linux")
    for item in installers.iterdir():
        shutil.copy2(item, package / item.name)
    (package / "README.txt").write_text(
        "LabTwin agent\n=============\n"
        + (
            "1. Get an enrollment code from LabTwin > Workstations > Add computer.\n"
            "2. Right-click PowerShell > Run as administrator, then:\n"
            "   .\\install.ps1 -Server http://YOUR-SERVER:5000 -Code XXXXX-XXXXX\n"
            "3. Remove with: .\\uninstall.ps1\n"
            if IS_WINDOWS
            else "1. Get an enrollment code from LabTwin > Workstations > Add computer.\n"
            "2. sudo ./install.sh --server http://YOUR-SERVER:5000 --code XXXXX-XXXXX\n"
            "3. Remove with: sudo ./uninstall.sh\n"
        ),
        encoding="utf-8",
    )

    if IS_WINDOWS:
        archive = dist_dir / f"{package.name}.zip"
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
            for f in package.iterdir():
                zf.write(f, f"{package.name}/{f.name}")
    else:
        archive = dist_dir / f"{package.name}.tar.gz"
        with tarfile.open(archive, "w:gz") as tf:
            tf.add(package, arcname=package.name)
    print(f"Built {archive}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
