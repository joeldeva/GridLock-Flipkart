"""Knowledge-graph-style event memory built from cleaned event history."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_PATH = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"


def _clean(value: object) -> str:
    if value is None or pd.isna(value):
        return "Unknown"
    return " ".join(str(value).strip().split()) or "Unknown"


class KnowledgeGraphService:
    """Lightweight JSON graph summary, not a graph database."""

    def __init__(self, dataset_path: str | Path = DEFAULT_DATASET_PATH) -> None:
        self.dataset_path = Path(dataset_path).expanduser().resolve()
        self._dataframe = pd.read_csv(self.dataset_path, low_memory=False)
        for column in ("event_cause", "corridor", "police_station", "severity_label"):
            self._dataframe[column] = self._dataframe[column].map(_clean)
        self._dataframe["risk_score"] = pd.to_numeric(
            self._dataframe["risk_score"], errors="coerce"
        ).fillna(0)

    def summary(self, limit: int = 8) -> dict[str, Any]:
        relationships: list[dict[str, Any]] = []
        specs = [
            (["event_cause", "corridor"], "frequently_occurs_on"),
            (["event_cause", "police_station"], "handled_by"),
            (["event_cause", "severity_label"], "associated_with_severity"),
        ]
        for columns, relation in specs:
            counts = (
                self._dataframe.groupby(columns, dropna=False)
                .size()
                .sort_values(ascending=False)
                .head(limit)
            )
            for keys, count in counts.items():
                source, target = keys
                relationships.append(
                    {
                        "source": str(source),
                        "relation": relation,
                        "target": str(target),
                        "count": int(count),
                    }
                )

        return {
            "nodes": {
                "event_causes": self._top_names("event_cause", limit),
                "corridors": self._top_names("corridor", limit),
                "police_stations": self._top_names("police_station", limit),
                "severity_levels": ["Low", "Medium", "High"],
            },
            "relationships": relationships,
            "insight": (
                "Historical event memory connects causes, corridors, stations, "
                "severity and closure patterns."
            ),
        }

    def event_memory(
        self, event_cause: str | None = None, corridor: str | None = None
    ) -> dict[str, Any]:
        filtered = self._dataframe
        if event_cause:
            filtered = filtered[
                filtered["event_cause"].str.casefold() == event_cause.casefold()
            ]
        if corridor:
            filtered = filtered[
                filtered["corridor"].str.casefold() == corridor.casefold()
            ]

        if filtered.empty:
            return {
                "historical_count": 0,
                "closure_rate": 0.0,
                "average_risk_score": 0.0,
                "top_police_stations": [],
                "common_severity": None,
                "recommended_note": "No matching event memory found; use base prediction and field review.",
            }

        closure = filtered["requires_road_closure"].astype(str).str.casefold().isin(
            {"true", "1", "yes"}
        )
        common_severity = str(filtered["severity_label"].value_counts().idxmax())
        return {
            "historical_count": int(len(filtered)),
            "closure_rate": round(float(closure.mean()), 4),
            "average_risk_score": round(float(filtered["risk_score"].mean()), 2),
            "top_police_stations": self._top_names("police_station", limit=5, dataframe=filtered),
            "common_severity": common_severity,
            "recommended_note": (
                "Use this knowledge graph style event memory as context for operator review, "
                "not as an automatic enforcement decision."
            ),
        }

    def _top_names(
        self, column: str, limit: int, dataframe: pd.DataFrame | None = None
    ) -> list[dict[str, Any]]:
        source = self._dataframe if dataframe is None else dataframe
        counts = source[column].value_counts().head(limit)
        return [{"name": str(name), "count": int(count)} for name, count in counts.items()]
