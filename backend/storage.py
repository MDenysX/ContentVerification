"""
Minimal JSON-file repository standing in for a database.

Each repository owns one .json file holding a list of objects. Every
read loads the whole file, every write rewrites the whole file
(atomically, via a temp-file + rename) under a lock. That's the right
tradeoff for a small/medium catalog of products and reviews, not for
high write concurrency.

IMPORTANT: the lock here only protects against concurrent requests
within a single process. If you run uvicorn with --workers > 1 (or
multiple processes generally), each process gets its own lock and
this stops being safe. Run a single worker, or move to a real
database before scaling out.
"""

from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Generic, Optional, Type, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class JSONRepository(Generic[T]):
    def __init__(self, file_path: Path, model: Type[T]):
        self.file_path = file_path
        self.model = model
        self._lock = Lock()

        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        if not self.file_path.exists():
            self.file_path.write_text("[]", encoding="utf-8")

    # -- internal ---------------------------------------------------------

    def _read_all(self) -> list[dict]:
        with self._lock:
            raw = self.file_path.read_text(encoding="utf-8")
            return json.loads(raw) if raw.strip() else []

    def _write_all(self, items: list[dict]) -> None:
        with self._lock:
            tmp_path = self.file_path.with_suffix(".tmp")
            tmp_path.write_text(
                json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            tmp_path.replace(self.file_path)

    # -- public API ---------------------------------------------------------

    def list(self) -> list[T]:
        return [self.model(**item) for item in self._read_all()]

    def get(self, item_id: str) -> Optional[T]:
        for item in self._read_all():
            if item.get("id") == item_id:
                return self.model(**item)
        return None

    def create(self, obj: T) -> T:
        items = self._read_all()
        items.append(obj.model_dump(mode="json"))
        self._write_all(items)
        return obj

    def bulk_create(self, objs: list[T]) -> list[T]:
        if not objs:
            return objs
        items = self._read_all()
        items.extend(o.model_dump(mode="json") for o in objs)
        self._write_all(items)
        return objs

    def update(self, item_id: str, obj: T) -> Optional[T]:
        items = self._read_all()
        for i, item in enumerate(items):
            if item.get("id") == item_id:
                items[i] = obj.model_dump(mode="json")
                self._write_all(items)
                return obj
        return None

    def delete(self, item_id: str) -> bool:
        items = self._read_all()
        remaining = [item for item in items if item.get("id") != item_id]
        if len(remaining) == len(items):
            return False
        self._write_all(remaining)
        return True
