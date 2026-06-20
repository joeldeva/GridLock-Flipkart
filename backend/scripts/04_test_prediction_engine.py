"""Smoke-test the AstraFlow prediction engine with cleaned event records."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.prediction_engine import (  # noqa: E402
    DEFAULT_FEATURES_PATH,
    DEFAULT_MODEL_PATH,
    PredictionEngine,
    PredictionEngineError,
)


DEFAULT_DATASET = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"
EXPECTED_OUTPUT_FIELDS = {
    "road_closure_probability",
    "risk_score",
    "severity_label",
    "estimated_duration_minutes",
    "manpower_required",
    "barricades_required",
    "diversion_required",
    "action_plan",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Test the AstraFlow prediction engine.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL_PATH)
    parser.add_argument("--features", type=Path, default=DEFAULT_FEATURES_PATH)
    parser.add_argument("--row", type=int, default=0, help="Clean CSV row to test")
    return parser.parse_args()


def validate_output(result: dict[str, object]) -> None:
    if set(result) != EXPECTED_OUTPUT_FIELDS:
        raise AssertionError("prediction output fields do not match the contract")
    if not 0 <= float(result["road_closure_probability"]) <= 1:
        raise AssertionError("road_closure_probability is outside [0, 1]")
    if not 0 <= int(result["risk_score"]) <= 100:
        raise AssertionError("risk_score is outside [0, 100]")
    if result["severity_label"] not in {"Low", "Medium", "High"}:
        raise AssertionError("invalid severity_label")
    if int(result["estimated_duration_minutes"]) <= 0:
        raise AssertionError("estimated duration must be positive")
    if int(result["manpower_required"]) < 1:
        raise AssertionError("manpower_required must be positive")
    if int(result["barricades_required"]) < 0:
        raise AssertionError("barricades_required cannot be negative")
    if not isinstance(result["diversion_required"], bool):
        raise AssertionError("diversion_required must be boolean")
    if not result["action_plan"] or len(result["action_plan"]) > 4:
        raise AssertionError("action_plan must contain one to four actions")


def main() -> int:
    args = parse_args()
    dataset_path = args.dataset.expanduser().resolve()
    if not dataset_path.is_file():
        print(f"Error: dataset not found at '{dataset_path}'.", file=sys.stderr)
        return 1

    try:
        dataframe = pd.read_csv(dataset_path, low_memory=False)
        if not 0 <= args.row < len(dataframe):
            raise ValueError(f"--row must be between 0 and {len(dataframe) - 1}")
        event = dataframe.iloc[args.row].to_dict()

        # Exercise datetime derivation instead of trusting precomputed time flags.
        for feature in (
            "event_hour_ist",
            "event_day_of_week_ist",
            "event_month_ist",
            "is_weekend_ist",
            "is_peak_hour_ist",
        ):
            event.pop(feature, None)

        engine = PredictionEngine(args.model, args.features)
        result = engine.predict(event)
        validate_output(result)
    except (OSError, ValueError, PredictionEngineError, AssertionError) as error:
        print(f"Error: prediction engine test failed: {error}", file=sys.stderr)
        return 1

    print(json.dumps(result, indent=2))
    print("\nPrediction engine validation passed.")
    print(
        "estimated_duration_minutes is a rule-based incident-handling estimate, "
        "not a congestion-delay prediction."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
