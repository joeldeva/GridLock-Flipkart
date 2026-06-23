"""End-to-end pitch-readiness validation for AstraFlow AI."""

from __future__ import annotations

import json
import sys
from contextlib import contextmanager
from pathlib import Path

from fastapi.testclient import TestClient


PROJECT_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.main import app  # noqa: E402
from backend.app.prediction_engine import PredictionEngine  # noqa: E402


SAMPLE = {
    "event_type": "unplanned", "event_cause": "accident",
    "latitude": 12.9177, "longitude": 77.6238, "corridor": "ORR East 1",
    "police_station": "HSR Layout", "priority": "High", "event_hour_ist": 18,
    "event_day_of_week_ist": "Friday", "event_month_ist": 6,
    "is_weekend_ist": False, "is_peak_hour_ist": True,
}

REQUIRED_FILES = [
    "backend/models/clean_events.csv", "backend/models/road_closure_model.joblib",
    "backend/models/model_features.json", "backend/reports/model_card.md",
    "backend/reports/dataset_sheet.md", "backend/reports/evaluation_summary.md",
]
LEAKAGE_COLUMNS = {
    "status", "closed_datetime", "resolved_datetime", "resolved_at_latitude",
    "resolved_at_longitude", "closed_by_id", "resolved_by_id", "modified_datetime",
    "risk_score", "severity_label", "end_datetime",
}
EXPECTED_MODEL_VERSION = "logistic-regression-chronological-v1.0"


@contextmanager
def preserve_demo_events():
    path = PROJECT_ROOT / "backend" / "reports" / "demo_events.jsonl"
    with preserve_file(path):
        yield


@contextmanager
def preserve_file(path: Path):
    original = path.read_bytes() if path.is_file() else None
    try:
        yield
    finally:
        if original is None:
            path.unlink(missing_ok=True)
        else:
            path.write_bytes(original)


def validate() -> None:
    for relative in REQUIRED_FILES:
        if not (PROJECT_ROOT / relative).is_file():
            raise AssertionError(f"Required artifact is missing: {relative}")

    features = json.loads((PROJECT_ROOT / "backend/models/model_features.json").read_text(encoding="utf-8"))
    leaked = sorted(set(features) & LEAKAGE_COLUMNS)
    if leaked:
        raise AssertionError(f"Leakage columns found in model features: {', '.join(leaked)}")

    engine_result = PredictionEngine().predict(SAMPLE)
    required_outputs = {
        "road_closure_probability", "risk_score", "severity_label",
        "estimated_duration_minutes", "manpower_required", "barricades_required",
        "diversion_required", "action_plan", "ambulance_required",
        "tow_trucks_required", "field_supervisor_required", "response_priority_band",
    }
    if not required_outputs.issubset(engine_result):
        raise AssertionError("Prediction engine is missing required fields")

    training_report = (PROJECT_ROOT / "backend/reports/model_training_report.md").read_text(
        encoding="utf-8"
    )
    if "chronological split" not in training_report.casefold():
        raise AssertionError("model training report does not mention chronological split")

    model_card = (PROJECT_ROOT / "backend/reports/model_card.md").read_text(
        encoding="utf-8"
    )
    if "selected official model: class-balanced logistic regression" not in model_card.casefold():
        raise AssertionError("model card does not identify Logistic Regression as the official model")

    wording_files = [
        PROJECT_ROOT / "README.md",
        PROJECT_ROOT / "backend/reports/model_card.md",
        PROJECT_ROOT / "backend/reports/dataset_sheet.md",
        PROJECT_ROOT / "backend/reports/evaluation_summary.md",
        *sorted((PROJECT_ROOT / "frontend/src").rglob("*.tsx")),
    ]
    forbidden_wording = (
        "real-time learning", "exact traffic delay", "autonomous closure",
        "true digital twin", "automatic continuous learning",
    )
    for path in wording_files:
        content = path.read_text(encoding="utf-8").casefold()
        matches = [phrase for phrase in forbidden_wording if phrase in content]
        if matches:
            raise AssertionError(
                f"pitch-unsafe wording found in {path.relative_to(PROJECT_ROOT)}: {', '.join(matches)}"
            )

    with (
        preserve_demo_events(),
        preserve_file(PROJECT_ROOT / "backend" / "reports" / "post_event_feedback.jsonl"),
        TestClient(app) as client,
    ):
        events = client.get(
            "/events", params={"limit": 500, "valid_coordinates_only": True}
        )
        if events.status_code != 200:
            raise AssertionError(f"/events failed: {events.text}")
        event_page = events.json()
        if event_page["returned_count"] != 500 or len(event_page["events"]) != 500:
            raise AssertionError("/events did not return the requested 500-event page")
        if event_page["total_available"] != 8_173:
            raise AssertionError("/events total_available does not match the cleaned dataset")

        event_debug = client.get("/events/debug")
        if event_debug.status_code != 200:
            raise AssertionError(f"/events/debug failed: {event_debug.text}")
        debug_payload = event_debug.json()
        if debug_payload["valid_coordinate_count"] < 500:
            raise AssertionError("too few valid coordinates are available for the map")
        sample_id = debug_payload["random_5_events_with_coordinates"][0]["id"]
        if client.get(f"/events/{sample_id}").status_code != 200:
            raise AssertionError("sampled event could not be retrieved by ID")

        created_demo = client.post("/events/demo-create", json=SAMPLE)
        if created_demo.status_code != 200:
            raise AssertionError(f"/events/demo-create failed: {created_demo.text}")
        demo_payload = created_demo.json()
        if demo_payload.get("source") != "demo_simulator":
            raise AssertionError("created demo event is not clearly labeled")

        demo_events = client.get("/events/demo")
        if demo_events.status_code != 200 or not any(
            event["id"] == demo_payload["id"] for event in demo_events.json()
        ):
            raise AssertionError("/events/demo did not return the created demo event")

        events_with_demo = client.get(
            "/events",
            params={
                "limit": 500,
                "valid_coordinates_only": True,
                "include_demo_events": True,
            },
        )
        if events_with_demo.status_code != 200 or not any(
            event["id"] == demo_payload["id"]
            for event in events_with_demo.json()["events"]
        ):
            raise AssertionError("/events did not include the created demo event")

        prediction = client.post("/predict", json=SAMPLE)
        if prediction.status_code != 200:
            raise AssertionError(f"/predict failed: {prediction.text}")
        prediction_payload = prediction.json()
        if "prediction_explanation" not in prediction_payload:
            raise AssertionError("/predict is missing prediction_explanation")
        for field in ("ambulance_required", "tow_trucks_required", "historical_similarity"):
            if field not in prediction_payload:
                raise AssertionError(f"/predict is missing {field}")

        comparison = client.post(
            "/scenario/compare",
            json={"scenario_a": SAMPLE, "scenario_b": {**SAMPLE, "event_hour_ist": 14, "is_peak_hour_ist": False}},
        )
        if comparison.status_code != 200 or "comparison" not in comparison.json():
            raise AssertionError(f"/scenario/compare failed: {comparison.text}")

        knowledge_summary = client.get("/knowledge-graph/summary")
        if knowledge_summary.status_code != 200 or "relationships" not in knowledge_summary.json():
            raise AssertionError(f"/knowledge-graph/summary failed: {knowledge_summary.text}")

        event_memory = client.get(
            "/knowledge-graph/event-memory",
            params={"event_cause": "accident", "corridor": "ORR East 1"},
        )
        if event_memory.status_code != 200 or "historical_count" not in event_memory.json():
            raise AssertionError(f"/knowledge-graph/event-memory failed: {event_memory.text}")

        feedback = client.post(
            "/feedback/post-event",
            json={
                "event_id": "validation_event",
                "actual_road_closure": True,
                "actual_handling_duration_minutes": 45,
                "actual_manpower_used": 5,
                "actual_barricades_used": 3,
                "diversion_used": True,
                "operator_notes": "validation feedback record",
            },
        )
        if feedback.status_code != 200 or feedback.json().get("learning_mode") != "feedback_capture_only":
            raise AssertionError(f"/feedback/post-event failed: {feedback.text}")

        feedback_summary = client.get("/feedback/summary")
        if feedback_summary.status_code != 200 or "feedback_count" not in feedback_summary.json():
            raise AssertionError(f"/feedback/summary failed: {feedback_summary.text}")

        simulation = client.post("/digital-twin/simulate", json={"base_event": SAMPLE})
        simulation_payload = simulation.json() if simulation.status_code == 200 else {}
        plan_names = [plan.get("plan_name", "") for plan in simulation_payload.get("plans", [])]
        if (
            simulation.status_code != 200
            or simulation_payload.get("simulation_type") != "digital_twin_lite_scenario_simulation"
            or not all(any(f"Plan {name}" in plan for plan in plan_names) for name in ("A", "B", "C"))
        ):
            raise AssertionError(f"/digital-twin/simulate failed: {simulation.text}")

        agent_decision = client.post("/agents/decision", json=SAMPLE)
        if agent_decision.status_code != 200 or agent_decision.json().get("agent_mode") != "orchestrated_decision_support":
            raise AssertionError(f"/agents/decision failed: {agent_decision.text}")

        for endpoint in ("/kpis", "/monitoring/summary"):
            response = client.get(endpoint)
            if response.status_code != 200:
                raise AssertionError(f"{endpoint} failed: {response.text}")
            if (
                endpoint == "/monitoring/summary"
                and response.json().get("model_version") != EXPECTED_MODEL_VERSION
            ):
                raise AssertionError("monitoring reports a stale model version")

        log_path = PROJECT_ROOT / "backend/reports/prediction_requests.jsonl"
        latest_log = json.loads(log_path.read_text(encoding="utf-8").splitlines()[-1])
        if latest_log.get("model_version") != EXPECTED_MODEL_VERSION:
            raise AssertionError("prediction request log contains a stale model version")


def main() -> int:
    try:
        validate()
    except Exception as error:
        print(f"FINAL VALIDATION FAILED: {error}", file=sys.stderr)
        return 1
    print(
        "FINAL VALIDATION PASSED: AstraFlow AI includes advanced decision-support "
        "modules with safe MVP framing."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
