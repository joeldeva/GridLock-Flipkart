"""Reusable prediction and traffic-police recommendation engine for AstraFlow AI."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import joblib
import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL_PATH = PROJECT_ROOT / "backend" / "models" / "road_closure_model.joblib"
DEFAULT_FEATURES_PATH = PROJECT_ROOT / "backend" / "models" / "model_features.json"

EXPECTED_FEATURES = [
    "event_type",
    "event_cause",
    "latitude",
    "longitude",
    "corridor",
    "police_station",
    "priority",
    "event_hour_ist",
    "event_day_of_week_ist",
    "event_month_ist",
    "is_weekend_ist",
    "is_peak_hour_ist",
]

TIME_FEATURES = {
    "event_hour_ist",
    "event_day_of_week_ist",
    "event_month_ist",
    "is_weekend_ist",
    "is_peak_hour_ist",
}

CAUSE_RISK_POINTS = {
    "accident": 30,
    "fire": 30,
    "congestion": 25,
    "water_logging": 25,
    "tree_fall": 25,
    "construction": 15,
    "pot_holes": 15,
    "road_conditions": 15,
    "vehicle_breakdown": 15,
    "public_event": 10,
    "others": 5,
}

CAUSE_DURATION_MINUTES = {
    "accident": 45,
    "fire": 60,
    "congestion": 30,
    "water_logging": 50,
    "tree_fall": 60,
    "construction": 90,
    "pot_holes": 35,
    "road_conditions": 40,
    "vehicle_breakdown": 30,
    "public_event": 75,
    "others": 25,
}

PRIORITY_RISK_POINTS = {"High": 25, "Medium": 15, "Low": 5}
VALID_DAYS = {
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
}
IST = ZoneInfo("Asia/Kolkata")


class PredictionEngineError(ValueError):
    """Raised when model artifacts or prediction inputs are invalid."""


def _snake_case(value: object) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower()).strip("_")
    if not cleaned:
        raise PredictionEngineError("categorical values cannot be empty")
    return cleaned


def _clean_text(value: object, field: str) -> str:
    if value is None or pd.isna(value):
        return "Unknown"
    cleaned = " ".join(str(value).strip().split())
    return cleaned or "Unknown"


def _as_bool(value: object, field: str) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, int) and value in (0, 1):
        return bool(value)
    normalized = str(value).strip().lower()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no"}:
        return False
    raise PredictionEngineError(f"{field} must be a boolean")


def _event_datetime_ist(value: object) -> pd.Timestamp:
    try:
        parsed = pd.Timestamp(value)
    except (TypeError, ValueError) as error:
        raise PredictionEngineError(f"invalid event datetime: {value!r}") from error
    if pd.isna(parsed):
        raise PredictionEngineError("event datetime cannot be missing")
    if parsed.tzinfo is None:
        return parsed.tz_localize(IST)
    return parsed.tz_convert(IST)


class PredictionEngine:
    """Load the trained pipeline once and produce event-level recommendations."""

    def __init__(
        self,
        model_path: str | Path = DEFAULT_MODEL_PATH,
        features_path: str | Path = DEFAULT_FEATURES_PATH,
    ) -> None:
        self.model_path = Path(model_path).expanduser().resolve()
        self.features_path = Path(features_path).expanduser().resolve()
        self._validate_artifact_paths()

        try:
            self.feature_names = json.loads(
                self.features_path.read_text(encoding="utf-8")
            )
            self.model = joblib.load(self.model_path)
        except (OSError, json.JSONDecodeError) as error:
            raise PredictionEngineError(f"unable to load model artifacts: {error}") from error

        if self.feature_names != EXPECTED_FEATURES:
            raise PredictionEngineError(
                "model_features.json does not match the approved feature contract"
            )
        model_features = list(getattr(self.model, "feature_names_in_", []))
        if model_features != self.feature_names:
            raise PredictionEngineError(
                "serialized model feature names do not match model_features.json"
            )

    def _validate_artifact_paths(self) -> None:
        missing = [
            str(path)
            for path in (self.model_path, self.features_path)
            if not path.is_file()
        ]
        if missing:
            raise PredictionEngineError(
                f"required model artifact not found: {', '.join(missing)}"
            )

    def _prepare_event(self, event: Mapping[str, Any]) -> dict[str, Any]:
        prepared = dict(event)
        missing_time_features = TIME_FEATURES.difference(prepared)
        if missing_time_features:
            timestamp = prepared.get("event_datetime_ist", prepared.get("start_datetime"))
            if timestamp is None:
                names = ", ".join(sorted(missing_time_features))
                raise PredictionEngineError(
                    f"missing time features ({names}) and no event datetime was supplied"
                )
            local_time = _event_datetime_ist(timestamp)
            prepared.update(
                {
                    "event_hour_ist": local_time.hour,
                    "event_day_of_week_ist": local_time.day_name(),
                    "event_month_ist": local_time.month,
                    "is_weekend_ist": local_time.dayofweek >= 5,
                    "is_peak_hour_ist": 7 <= local_time.hour <= 11
                    or 17 <= local_time.hour <= 21,
                }
            )

        missing = [feature for feature in self.feature_names if feature not in prepared]
        if missing:
            raise PredictionEngineError(
                f"event is missing required features: {', '.join(missing)}"
            )

        try:
            latitude = float(prepared["latitude"])
            longitude = float(prepared["longitude"])
            event_hour = int(prepared["event_hour_ist"])
            event_month = int(prepared["event_month_ist"])
        except (TypeError, ValueError) as error:
            raise PredictionEngineError(
                "latitude, longitude, event_hour_ist, and event_month_ist must be numeric"
            ) from error

        if not -90 <= latitude <= 90:
            raise PredictionEngineError("latitude must be between -90 and 90")
        if not -180 <= longitude <= 180:
            raise PredictionEngineError("longitude must be between -180 and 180")
        if not 0 <= event_hour <= 23:
            raise PredictionEngineError("event_hour_ist must be between 0 and 23")
        if not 1 <= event_month <= 12:
            raise PredictionEngineError("event_month_ist must be between 1 and 12")

        event_day = _clean_text(prepared["event_day_of_week_ist"], "event_day_of_week_ist").title()
        if event_day not in VALID_DAYS:
            raise PredictionEngineError("event_day_of_week_ist is not a valid weekday")

        priority_value = _clean_text(prepared["priority"], "priority").title()
        if priority_value not in {"Low", "Medium", "High", "Unknown"}:
            priority_value = "Unknown"

        return {
            "event_type": _snake_case(prepared["event_type"]),
            "event_cause": _snake_case(prepared["event_cause"]),
            "latitude": latitude,
            "longitude": longitude,
            "corridor": _clean_text(prepared["corridor"], "corridor"),
            "police_station": _clean_text(
                prepared["police_station"], "police_station"
            ),
            "priority": priority_value,
            "event_hour_ist": event_hour,
            "event_day_of_week_ist": event_day,
            "event_month_ist": event_month,
            "is_weekend_ist": _as_bool(
                prepared["is_weekend_ist"], "is_weekend_ist"
            ),
            "is_peak_hour_ist": _as_bool(
                prepared["is_peak_hour_ist"], "is_peak_hour_ist"
            ),
        }

    def prepare_input(self, event: Mapping[str, Any]) -> dict[str, Any]:
        """Return the normalized feature mapping used by the trained pipeline."""
        return self._prepare_event(event)

    def _road_closure_probability(self, prepared: Mapping[str, Any]) -> float:
        model_input = pd.DataFrame([prepared], columns=self.feature_names)
        classes = list(self.model.classes_)
        try:
            positive_index = classes.index(True)
        except ValueError as error:
            raise PredictionEngineError(
                "trained model does not expose the road-closure=True class"
            ) from error
        return float(self.model.predict_proba(model_input)[0, positive_index])

    @staticmethod
    def _risk_score(prepared: Mapping[str, Any]) -> int:
        score = 0
        score += 10 if prepared["event_type"] == "unplanned" else 0
        score += CAUSE_RISK_POINTS.get(prepared["event_cause"], 0)
        score += PRIORITY_RISK_POINTS.get(prepared["priority"], 0)
        if prepared["corridor"].strip().casefold() not in {"unknown", "non-corridor"}:
            score += 10
        score += 15 if prepared["is_peak_hour_ist"] else 0
        return min(100, max(0, score))

    @staticmethod
    def _severity_label(risk_score: int) -> str:
        if risk_score <= 35:
            return "Low"
        if risk_score <= 65:
            return "Medium"
        return "High"

    @staticmethod
    def _estimated_duration_minutes(
        prepared: Mapping[str, Any],
        probability: float,
        severity: str,
    ) -> int:
        duration = CAUSE_DURATION_MINUTES.get(prepared["event_cause"], 30)
        duration += 15 if prepared["event_type"] == "planned" else 5
        duration += round(probability * 30)
        duration += 10 if prepared["is_peak_hour_ist"] else 0
        duration += {"Low": 0, "Medium": 15, "High": 30}[severity]
        rounded = int(5 * round(duration / 5))
        return min(180, max(15, rounded))

    @staticmethod
    def _resource_requirements(severity: str, probability: float) -> tuple[int, int]:
        manpower = {"Low": 2, "Medium": 4, "High": 6}[severity]
        barricades = {"Low": 0, "Medium": 2, "High": 4}[severity]
        if probability >= 0.75:
            manpower += 2
            barricades += 2
        elif probability >= 0.50:
            manpower += 1
            barricades += 1
        return min(manpower, 8), min(barricades, 6)

    @staticmethod
    def _extended_resource_requirements(
        prepared: Mapping[str, Any],
        severity: str,
        probability: float,
        risk_score: int,
    ) -> dict[str, Any]:
        cause = prepared["event_cause"]
        ambulance_required = 0
        tow_trucks_required = 0

        if cause == "accident" and severity == "High":
            ambulance_required = 2 if risk_score >= 85 else 1
        elif cause == "accident" and severity == "Medium":
            ambulance_required = 1

        if cause == "vehicle_breakdown" and severity == "High":
            tow_trucks_required = 2
        elif cause == "vehicle_breakdown" and severity == "Medium":
            tow_trucks_required = 1
        elif cause == "accident" and severity == "High":
            tow_trucks_required = 1

        if risk_score >= 85 or probability >= 0.70:
            response_priority_band = "P1 Critical"
        elif risk_score >= 65:
            response_priority_band = "P2 High"
        elif risk_score >= 36:
            response_priority_band = "P3 Moderate"
        else:
            response_priority_band = "P4 Low"

        return {
            "ambulance_required": ambulance_required,
            "tow_trucks_required": tow_trucks_required,
            "field_supervisor_required": severity == "High" or probability >= 0.50,
            "response_priority_band": response_priority_band,
        }

    @staticmethod
    def _action_plan(
        prepared: Mapping[str, Any],
        severity: str,
        probability: float,
        manpower: int,
        barricades: int,
        diversion_required: bool,
        ambulance_required: int = 0,
        tow_trucks_required: int = 0,
        field_supervisor_required: bool = False,
    ) -> list[str]:
        corridor = prepared["corridor"]
        location = "the incident location" if corridor == "Unknown" else corridor
        actions = [f"Deploy {manpower} traffic officers near {location}."]
        if ambulance_required:
            actions.append(f"Dispatch {ambulance_required} ambulance support unit(s).")
        if tow_trucks_required:
            actions.append(f"Dispatch {tow_trucks_required} tow support unit(s).")
        if field_supervisor_required:
            actions.append("Assign a field supervisor for on-ground coordination.")
        if barricades:
            closure_type = "controlled closure" if probability >= 0.50 else "lane control"
            actions.append(f"Stage {barricades} barricades for {closure_type}.")
        if diversion_required:
            actions.append("Activate the diversion route advisory and update field signage.")
        else:
            actions.append("Keep the primary route open with monitored lane control.")
        interval = {"Low": 30, "Medium": 20, "High": 15}[severity]
        actions.append(f"Reassess the incident and traffic conditions after {interval} minutes.")
        return actions

    def predict(self, event: Mapping[str, Any]) -> dict[str, Any]:
        """Predict closure probability and return deterministic operational guidance."""
        prepared = self._prepare_event(event)
        probability = self._road_closure_probability(prepared)
        risk_score = self._risk_score(prepared)
        severity = self._severity_label(risk_score)
        duration = self._estimated_duration_minutes(
            prepared, probability, severity
        )
        manpower, barricades = self._resource_requirements(severity, probability)
        diversion_required = probability >= 0.50 or severity == "High"
        extended_resources = self._extended_resource_requirements(
            prepared, severity, probability, risk_score
        )
        action_plan = self._action_plan(
            prepared,
            severity,
            probability,
            manpower,
            barricades,
            diversion_required,
            extended_resources["ambulance_required"],
            extended_resources["tow_trucks_required"],
            extended_resources["field_supervisor_required"],
        )
        return {
            "road_closure_probability": round(probability, 4),
            "risk_score": risk_score,
            "severity_label": severity,
            "estimated_duration_minutes": duration,
            "manpower_required": manpower,
            "barricades_required": barricades,
            "diversion_required": diversion_required,
            **extended_resources,
            "action_plan": action_plan,
        }

    def predict_many(
        self, events: Sequence[Mapping[str, Any]]
    ) -> list[dict[str, Any]]:
        """Predict multiple events using the same loaded model artifacts."""
        return [self.predict(event) for event in events]
