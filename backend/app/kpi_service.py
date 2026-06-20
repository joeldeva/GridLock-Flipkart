"""Transparent operational KPI and proxy calculations for AstraFlow."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd

from backend.app.prediction_engine import PredictionEngine


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"


@lru_cache(maxsize=1)
def calculate_kpis() -> dict[str, Any]:
    dataframe = pd.read_csv(DATASET_PATH, low_memory=False)
    engine = PredictionEngine()
    model_input = dataframe.loc[:, engine.feature_names]
    positive_index = list(engine.model.classes_).index(True)
    probabilities = engine.model.predict_proba(model_input)[:, positive_index]

    total_duration = 0
    total_manpower = 0
    total_barricades = 0
    for row, probability in zip(dataframe.itertuples(index=False), probabilities):
        prepared = {
            "event_type": row.event_type,
            "event_cause": row.event_cause,
            "is_peak_hour_ist": bool(row.is_peak_hour_ist),
        }
        severity = str(row.severity_label)
        total_duration += engine._estimated_duration_minutes(prepared, float(probability), severity)
        manpower, barricades = engine._resource_requirements(severity, float(probability))
        total_manpower += manpower
        total_barricades += barricades

    total = len(dataframe)
    peak = dataframe["is_peak_hour_ist"].astype(bool)
    high = dataframe["severity_label"].eq("High")
    return {
        "metric_type": "operational_proxy",
        "disclaimer": "Demo operational KPIs and proxy metrics; not official government KPIs or real congestion-delay measures.",
        "total_incidents": total,
        "planned_events": int(dataframe["event_type"].eq("planned").sum()),
        "unplanned_events": int(dataframe["event_type"].eq("unplanned").sum()),
        "road_closure_rate_percent": round(dataframe["requires_road_closure"].astype(bool).mean() * 100, 2),
        "high_severity_count": int(high.sum()),
        "medium_severity_count": int(dataframe["severity_label"].eq("Medium").sum()),
        "low_severity_count": int(dataframe["severity_label"].eq("Low").sum()),
        "peak_hour_incidents": int(peak.sum()),
        "top_corridor_by_volume": str(dataframe["corridor"].fillna("Unknown").value_counts().index[0]),
        "top_police_station_by_volume": str(dataframe["police_station"].fillna("Unknown").value_counts().index[0]),
        "estimated_average_handling_duration_minutes": round(total_duration / total, 1),
        "high_risk_peak_hour_events": int((high & peak).sum()),
        "proxy_secondary_risk_events": int((high & peak).sum()),
        "resource_load_estimate": {
            "estimated_total_manpower_required": total_manpower,
            "estimated_total_barricades_required": total_barricades,
        },
    }
