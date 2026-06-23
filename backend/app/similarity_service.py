"""Historical similarity lookup for AstraFlow decision support."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Mapping

import pandas as pd

from backend.app.prediction_engine import PredictionEngine


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_PATH = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"


def _text(value: object) -> str:
    if value is None or pd.isna(value):
        return "Unknown"
    return " ".join(str(value).strip().split()) or "Unknown"


def _key(value: object) -> str:
    return _text(value).casefold().replace(" ", "_").replace("-", "_")


def _distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2) ** 2
    )
    return radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class HistoricalSimilarityService:
    """Find similar historical events using transparent weighted rules."""

    def __init__(
        self,
        dataset_path: str | Path = DEFAULT_DATASET_PATH,
        engine: PredictionEngine | None = None,
    ) -> None:
        self.dataset_path = Path(dataset_path).expanduser().resolve()
        self.engine = engine or PredictionEngine()
        self._dataframe = self._load_data()

    def _load_data(self) -> pd.DataFrame:
        dataframe = pd.read_csv(self.dataset_path, low_memory=False)
        required = {
            "id",
            "event_type",
            "event_cause",
            "latitude",
            "longitude",
            "corridor",
            "police_station",
            "priority",
            "requires_road_closure",
            "risk_score",
            "severity_label",
            "start_datetime",
            "is_peak_hour_ist",
        }
        missing = sorted(required.difference(dataframe.columns))
        if missing:
            raise RuntimeError(f"cleaned dataset is missing columns: {', '.join(missing)}")
        for column in ("latitude", "longitude", "risk_score"):
            dataframe[column] = pd.to_numeric(dataframe[column], errors="coerce")
        dataframe = dataframe.dropna(subset=["latitude", "longitude"])
        dataframe = dataframe[
            dataframe["latitude"].between(-90, 90)
            & dataframe["longitude"].between(-180, 180)
        ].copy()
        return dataframe

    def get_historical_similarity(
        self, input_event: Mapping[str, Any], top_k: int = 5
    ) -> dict[str, Any]:
        prepared = self.engine.prepare_input(input_event)
        if self._dataframe.empty:
            return {
                "similarity_score": 0,
                "top_matches": [],
                "historical_pattern_summary": "No valid historical coordinate matches were available.",
            }

        rows: list[dict[str, Any]] = []
        for row in self._dataframe.itertuples(index=False):
            distance = _distance_km(
                prepared["latitude"],
                prepared["longitude"],
                float(row.latitude),
                float(row.longitude),
            )
            geo_score = max(0.0, 20.0 * (1.0 - min(distance, 10.0) / 10.0))
            score = geo_score
            score += 20 if _key(row.event_cause) == prepared["event_cause"] else 0
            score += 15 if _text(row.corridor).casefold() == prepared["corridor"].casefold() else 0
            score += 15 if _text(row.police_station).casefold() == prepared["police_station"].casefold() else 0
            score += 10 if _text(row.priority).casefold() == prepared["priority"].casefold() else 0
            score += 10 if _key(row.event_type) == prepared["event_type"] else 0
            score += 10 if bool(row.is_peak_hour_ist) == bool(prepared["is_peak_hour_ist"]) else 0
            rows.append(
                {
                    "id": str(row.id),
                    "event_type": _text(row.event_type),
                    "event_cause": _text(row.event_cause),
                    "corridor": _text(row.corridor),
                    "police_station": _text(row.police_station),
                    "priority": _text(row.priority),
                    "requires_road_closure": bool(row.requires_road_closure),
                    "risk_score": int(row.risk_score),
                    "severity_label": _text(row.severity_label),
                    "start_datetime": _text(row.start_datetime),
                    "similarity_score": round(min(100.0, score), 2),
                }
            )

        top_matches = sorted(rows, key=lambda item: item["similarity_score"], reverse=True)[:top_k]
        if top_matches:
            closure_rate = sum(item["requires_road_closure"] for item in top_matches) / len(top_matches) * 100
            summary = (
                f"Similar historical events on this corridor had "
                f"{closure_rate:.1f}% road closure rate."
            )
            top_score = top_matches[0]["similarity_score"]
        else:
            summary = "No close historical matches were found."
            top_score = 0

        return {
            "similarity_score": round(top_score, 2),
            "top_matches": top_matches,
            "historical_pattern_summary": summary,
        }


def get_historical_similarity(input_event: Mapping[str, Any], top_k: int = 5) -> dict[str, Any]:
    return HistoricalSimilarityService().get_historical_similarity(input_event, top_k=top_k)
