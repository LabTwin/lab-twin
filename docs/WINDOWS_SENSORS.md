# Real sensor data on Windows

LabTwin never invents readings. If a value cannot be read from the computer, the dashboard shows the reason ("not supported", "permission denied", "unavailable") instead of a number. The only generated data in the project is the two sample computers created by `npm run demo:seed`, which are labelled **DEMO**, hidden by default and never counted in dashboard totals.

## What the agent reads on any Windows PC, with no extra software
Real values from Windows itself: CPU load and frequency, memory and swap, disk usage and read/write speed, network speed, uptime, hardware description, battery charge and (on most laptops) battery wear.

## What Windows does not provide: CPU temperature and fan speed
Windows has no built-in way for a program to ask "what is the CPU temperature". The only thing it offers is the firmware's ACPI thermal zone, which many PCs do not publish at all, and which on others is a motherboard zone, not the CPU. Reading the CPU's own sensors needs a kernel driver, which is what tools such as LibreHardwareMonitor install.

The agent therefore tries, in order:
1. **LibreHardwareMonitor** (or OpenHardwareMonitor), if it is running on the PC. It publishes live sensors through Windows WMI, and the agent reads them: the CPU package temperature (Intel) or Tctl/Tdie (AMD) as the headline value, every other temperature sensor (cores, graphics card, drives) in the detail list, and the fastest fan.
2. The firmware's ACPI thermal zone, shown with the label "ACPI thermal zone" so nobody mistakes it for a CPU reading.
3. Otherwise: **not supported**, with the message "Run LibreHardwareMonitor on this PC to enable it." Alerts are never raised from a missing sensor.

## Turning on real temperatures in a lab
1. Download LibreHardwareMonitor from its official project page (github.com/LibreHardwareMonitor/LibreHardwareMonitor, Releases) and use the newest release. Check its release notes for the kernel driver it uses: the older WinRing0 driver is on Microsoft's vulnerable-driver blocklist and can be flagged by Windows Defender or refused when Memory Integrity is on; newer tools use the signed PawnIO driver instead. Test one PC before rolling it out.
2. Run it once as administrator (the driver needs it). In its Options menu choose to start with Windows, start minimised and minimise to the tray, so that it keeps running without anyone opening it.
3. Check that Windows can see it. In PowerShell:
   `Get-CimInstance -Namespace root/LibreHardwareMonitor -ClassName Sensor | Where-Object SensorType -eq 'Temperature' | Select-Object Name, Value`
   You should see the CPU temperatures.
4. Within about a minute the LabTwin dashboard shows the temperature and fan speed for that computer. No agent change or restart is needed.

LibreHardwareMonitor is a desktop program, so, as far as we know, it is running only while a user session exists. If your PCs sit at the sign-in screen, the dashboard shows "not supported" for temperature until someone signs in. Confirm this on one of your PCs.

## Disk health (SMART)
Install **smartmontools**. The agent finds `smartctl` on the PATH or in `C:\Program Files\smartmontools\bin`, and may require the Python agent to be run with administrator privileges. Run the Python monitoring agent with the permissions required by the sensor tools.

## What has been verified
* The reader is tested against sample data in the format LibreHardwareMonitor's WMI interface publishes (name, sensor type, identifier, value) for Intel and AMD layouts, single-sensor output, implausible values, caching and the fall-backs, and the server accepts what it produces.
* It has **not** been run on a real Windows PC with LibreHardwareMonitor. Do the check in step 3 above on one machine first; if the sensor names differ on your hardware, send me the output of that command and I will adjust the matching.


## Agent deployment note

The LabTwin monitoring agent runs from Python source. Install its Python dependencies and start it as described in `INSTALLATION.md`.
