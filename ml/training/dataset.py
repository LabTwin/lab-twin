from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

FEATURES = [
    "cpu_mean",
    "cpu_p95",
    "ram_mean",
    "ram_max",
    "temp_mean",
    "temp_max",
    "temp_available_fraction",
    "disk_pct_last",
    "disk_io_mean",
    "reallocated_last",
    "pending_last",
    "uncorrectable_last",
    "uptime_days_last",
    "samples",
]


def load_telemetry(path: Path) -> pd.DataFrame:
    rows = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        if row.get("kind") != "telemetry":
            continue
        smart = row.get("smart") or {}
        rows.append(
            {
                "workstationId": row["workstationId"],
                "ts": pd.to_datetime(row["ts"], utc=True),
                "cpu": row.get("cpu"),
                "ram": row.get("ram"),
                "tempC": row.get("tempC"),
                "diskPct": row.get("diskPct"),
                "io": (row.get("diskRead") or 0) + (row.get("diskWrite") or 0),
                "reallocated": smart.get("reallocated"),
                "pending": smart.get("pending"),
                "uncorrectable": smart.get("uncorrectable"),
                "uptimeSec": row.get("uptimeSec"),
            }
        )
    return pd.DataFrame(rows)


def load_failures(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path)
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
    return df[["workstationId", "timestamp", "kind"]]


def build_windows(
    telemetry: pd.DataFrame, failures: pd.DataFrame, horizon_days: int = 7, window_hours: int = 24, step_hours: int = 12
) -> pd.DataFrame:
    out = []
    window, step, horizon = pd.Timedelta(hours=window_hours), pd.Timedelta(hours=step_hours), pd.Timedelta(days=horizon_days)
    for ws, df in telemetry.groupby("workstationId"):
        df = df.sort_values("ts")
        fails = failures.loc[failures["workstationId"] == ws, "timestamp"].sort_values().to_list()
        first, last = df["ts"].iloc[0], df["ts"].iloc[-1]
        end = first + window
        while end <= last:
            chunk = df[(df["ts"] > end - window) & (df["ts"] <= end)]
            label = int(any(end < f <= end + horizon for f in fails))
            observable = end + horizon <= last or label == 1
            if len(chunk) >= 5 and observable:
                temps = chunk["tempC"].dropna()
                out.append(
                    {
                        "workstationId": ws,
                        "window_end": end,
                        "label": label,
                        "cpu_mean": chunk["cpu"].mean(),
                        "cpu_p95": chunk["cpu"].quantile(0.95),
                        "ram_mean": chunk["ram"].mean(),
                        "ram_max": chunk["ram"].max(),
                        "temp_mean": temps.mean() if len(temps) else np.nan,
                        "temp_max": temps.max() if len(temps) else np.nan,
                        "temp_available_fraction": len(temps) / len(chunk),
                        "disk_pct_last": chunk["diskPct"].dropna().iloc[-1] if chunk["diskPct"].notna().any() else np.nan,
                        "disk_io_mean": chunk["io"].mean(),
                        "reallocated_last": chunk["reallocated"].dropna().iloc[-1] if chunk["reallocated"].notna().any() else np.nan,
                        "pending_last": chunk["pending"].dropna().iloc[-1] if chunk["pending"].notna().any() else np.nan,
                        "uncorrectable_last": chunk["uncorrectable"].dropna().iloc[-1] if chunk["uncorrectable"].notna().any() else np.nan,
                        "uptime_days_last": chunk["uptimeSec"].iloc[-1] / 86400 if chunk["uptimeSec"].notna().any() else np.nan,
                        "samples": len(chunk),
                    }
                )
            end += step
    return pd.DataFrame(out)
