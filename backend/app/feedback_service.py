"""Post-event feedback capture for future AstraFlow model improvement."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from threading import Lock
from typing import Any
from zoneinfo import ZoneInfo


PROJECT_ROOT = Path(__file__).resolve().parents[2]
FEEDBACK_PATH = PROJECT_ROOT / "backend" / "reports" / "post_event_feedback.jsonl"
IST = ZoneInfo("Asia/Kolkata")
_LOCK = Lock()


class FeedbackService:
    """Append-only feedback loop prototype. It does not retrain models."""

    def __init__(self, path: str | Path = FEEDBACK_PATH) -> None:
        self.path = Path(path).expanduser().resolve()

    def store(self, payload: dict[str, Any]) -> dict[str, str]:
        record = {
            "captured_at_ist": datetime.now(IST).isoformat(timespec="seconds"),
            **payload,
        }
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with _LOCK, self.path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(record, ensure_ascii=True) + "\n")
        return {
            "status": "stored",
            "message": "Post-event feedback stored for future model improvement.",
            "learning_mode": "feedback_capture_only",
        }

    def records(self) -> list[dict[str, Any]]:
        if not self.path.is_file():
            return []
        records: list[dict[str, Any]] = []
        for line in self.path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            try:
                value = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(value, dict):
                records.append(value)
        return records

    def summary(self) -> dict[str, Any]:
        records = self.records()
        return {
            "feedback_count": len(records),
            "average_actual_duration": self._average(records, "actual_handling_duration_minutes"),
            "average_manpower_used": self._average(records, "actual_manpower_used"),
            "average_barricades_used": self._average(records, "actual_barricades_used"),
            "closure_rate_from_feedback": self._closure_rate(records),
            "note": "MVP captures feedback; retraining is future production scope.",
        }

    @staticmethod
    def _average(records: list[dict[str, Any]], field: str) -> float:
        values = [float(record[field]) for record in records if record.get(field) is not None]
        return round(sum(values) / len(values), 2) if values else 0.0

    @staticmethod
    def _closure_rate(records: list[dict[str, Any]]) -> float:
        if not records:
            return 0.0
        return round(sum(bool(record.get("actual_road_closure")) for record in records) / len(records), 4)
