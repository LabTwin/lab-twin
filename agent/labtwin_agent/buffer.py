from __future__ import annotations

import json
import os
from pathlib import Path


class Buffer:
    def __init__(self, path: Path, limit: int = 4000):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self.limit = limit
        self._count = self._recount()

    def _lines(self) -> list[str]:
        try:
            return [ln for ln in self.path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        except FileNotFoundError:
            return []

    def _recount(self) -> int:
        return len(self._lines())

    def _rewrite(self, lines: list[str]) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text("".join(f"{ln}\n" for ln in lines), encoding="utf-8")
        os.replace(tmp, self.path)
        self._count = len(lines)

    def push(self, sample: dict) -> None:
        line = json.dumps(sample, allow_nan=False, separators=(",", ":"))
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
        self._count += 1
        if self._count > self.limit:
            self._rewrite(self._lines()[-self.limit :])

    def peek(self, count: int) -> list[dict]:
        out = []
        for ln in self._lines()[:count]:
            try:
                out.append(json.loads(ln))
            # A partial line left by a power cut is skipped here and removed on the next drop().
            except ValueError:
                continue
        return out

    def drop(self, count: int) -> None:
        self._rewrite(self._lines()[count:])

    def size(self) -> int:
        return self._count
