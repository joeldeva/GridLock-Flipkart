"""Lightweight, privacy-safe prediction request monitoring."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from threading import Lock
from typing import Any
from zoneinfo import ZoneInfo

from backend.app.cloud_storage import firestore_client, uses_firestore


PROJECT_ROOT = Path(__file__).resolve().parents[2]
LOG_PATH = PROJECT_ROOT / "backend" / "reports" / "prediction_requests.jsonl"
MODEL_VERSION = "logistic-regression-chronological-v1.0"
IST = ZoneInfo("Asia/Kolkata")
_LOCK = Lock()


def log_prediction_request(
    *, latency_ms: float, status: str, probability: float | None = None,
    risk_score: int | None = None, severity_label: str | None = None,
    error: str | None = None,
) -> None:
    record = {
        "timestamp_ist": datetime.now(IST).isoformat(timespec="seconds"),
        "endpoint": "/predict",
        "latency_ms": round(latency_ms, 2),
        "status": status,
        "road_closure_probability": probability,
        "risk_score": risk_score,
        "severity_label": severity_label,
        "model_version": MODEL_VERSION,
        "error": error,
    }
    if uses_firestore():
        firestore_client().collection("prediction_requests").add(record)
        return

    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with _LOCK, LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record, ensure_ascii=True) + "\n")


def monitoring_summary() -> dict[str, Any]:
    records: list[dict[str, Any]] = []
    if uses_firestore():
        query = firestore_client().collection("prediction_requests").order_by(
            "timestamp_ist"
        )
        records = [document.to_dict() for document in query.stream()]
    elif LOG_PATH.is_file():
        for line in LOG_PATH.read_text(encoding="utf-8").splitlines():
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    latencies = [float(item["latency_ms"]) for item in records if item.get("latency_ms") is not None]
    severities: dict[str, int] = {}
    for item in records:
        severity = item.get("severity_label")
        if severity:
            severities[severity] = severities.get(severity, 0) + 1
    return {
        "total_prediction_requests": len(records),
        "average_latency_ms": round(sum(latencies) / len(latencies), 2) if latencies else 0.0,
        "error_count": sum(item.get("status") != "success" for item in records),
        "last_prediction_time": records[-1].get("timestamp_ist") if records else None,
        "model_version": MODEL_VERSION,
        "service_status": "healthy",
        "severity_distribution": severities,
    }
