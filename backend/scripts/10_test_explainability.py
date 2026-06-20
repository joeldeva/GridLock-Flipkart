"""Validate AstraFlow prediction explanations through the FastAPI contract."""

from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient


PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.main import app  # noqa: E402
from backend.app.explainability import explain_prediction  # noqa: E402
from backend.app.prediction_engine import PredictionEngine  # noqa: E402


SAMPLE_EVENT = {
    "event_type": "unplanned",
    "event_cause": "accident",
    "latitude": 12.9177,
    "longitude": 77.6238,
    "corridor": "ORR East 1",
    "police_station": "HSR Layout",
    "priority": "High",
    "event_hour_ist": 18,
    "event_day_of_week_ist": "Friday",
    "event_month_ist": 6,
    "is_weekend_ist": False,
    "is_peak_hour_ist": True,
}


def main() -> int:
    baseline = PredictionEngine().predict(SAMPLE_EVENT)
    with TestClient(app) as client:
        response = client.post("/predict", json=SAMPLE_EVENT)
    if response.status_code != 200:
        raise AssertionError(response.text)

    result = response.json()
    explanation = result.get("prediction_explanation")
    if not explanation:
        raise AssertionError("prediction_explanation is missing")
    if explanation["method"] not in {"SHAP", "model_contribution_fallback"}:
        raise AssertionError("unexpected explanation method")
    if not 1 <= len(explanation["top_factors"]) <= 5:
        raise AssertionError("explanation must contain one to five factors")
    for factor in explanation["top_factors"]:
        if factor["direction"] not in {"increases risk", "decreases risk"}:
            raise AssertionError("invalid explanation direction")
        if not factor["human_readable_reason"]:
            raise AssertionError("human-readable reason is missing")

    if result["road_closure_probability"] != baseline["road_closure_probability"]:
        raise AssertionError("explainability changed road-closure probability")
    if result["risk_score"] != baseline["risk_score"]:
        raise AssertionError("explainability changed risk score")

    prepared = PredictionEngine().prepare_input(SAMPLE_EVENT)
    with patch(
        "backend.app.explainability._load_shap_explainer",
        side_effect=ImportError("SHAP unavailable"),
    ):
        fallback = explain_prediction(prepared)
    if fallback["method"] != "model_contribution_fallback":
        raise AssertionError("model-contribution fallback was not used")
    if not fallback["top_factors"]:
        raise AssertionError("model-contribution fallback returned no factors")

    simulator_source = (
        PROJECT_ROOT / "frontend" / "src" / "components" / "Simulator.tsx"
    ).read_text(encoding="utf-8")
    if "Why this prediction?" not in simulator_source:
        raise AssertionError("frontend explanation panel is missing")
    if "explanationFactors" not in simulator_source or "top_factors" not in simulator_source:
        raise AssertionError("frontend does not render explanation factors")

    print(f"Explanation method: {explanation['method']}")
    for factor in explanation["top_factors"]:
        print(
            f"- {factor['feature']}: {factor['contribution']:+.4f} "
            f"({factor['direction']})"
        )
    print("Explainability validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
