"""Orchestrated decision-support wrapper for AstraFlow AI."""

from __future__ import annotations

from typing import Any, Mapping

from backend.app.prediction_engine import PredictionEngine
from backend.app.similarity_service import HistoricalSimilarityService


class AgentDecisionEngine:
    """Modular decision-support components, not autonomous agents."""

    def __init__(
        self,
        engine: PredictionEngine | None = None,
        similarity_service: HistoricalSimilarityService | None = None,
    ) -> None:
        self.engine = engine or PredictionEngine()
        self.similarity_service = similarity_service or HistoricalSimilarityService(engine=self.engine)

    def decide(self, input_event: Mapping[str, Any]) -> dict[str, Any]:
        prediction = self.engine.predict(input_event)
        similarity = self.similarity_service.get_historical_similarity(input_event, top_k=3)
        diversion_posture = (
            "activate_diversion"
            if prediction["diversion_required"]
            else "monitor_without_full_diversion"
        )
        return {
            "agent_mode": "orchestrated_decision_support",
            "traffic_risk_agent": {
                "role": "Predicts road-closure risk",
                "output": {
                    "road_closure_probability": prediction["road_closure_probability"],
                    "risk_score": prediction["risk_score"],
                    "severity_label": prediction["severity_label"],
                },
            },
            "resource_agent": {
                "role": "Recommends manpower, barricades, ambulance, tow support",
                "output": {
                    "manpower_required": prediction["manpower_required"],
                    "barricades_required": prediction["barricades_required"],
                    "ambulance_required": prediction["ambulance_required"],
                    "tow_trucks_required": prediction["tow_trucks_required"],
                    "field_supervisor_required": prediction["field_supervisor_required"],
                },
            },
            "diversion_agent": {
                "role": "Recommends diversion posture",
                "output": {
                    "diversion_required": prediction["diversion_required"],
                    "diversion_posture": diversion_posture,
                },
            },
            "learning_agent": {
                "role": "Checks historical similarity and feedback readiness",
                "output": {
                    "historical_similarity": similarity,
                    "learning_mode": "feedback_capture_only",
                },
            },
            "final_recommendation": {
                "priority_band": prediction["response_priority_band"],
                "recommended_plan": "Use digital-twin-lite scenario comparison for Plan A/B/C selection.",
                "operator_summary": (
                    f"{prediction['severity_label']} severity event with "
                    f"{prediction['road_closure_probability']:.0%} ML closure probability. "
                    f"{prediction['response_priority_band']} response recommended."
                ),
            },
            "disclaimer": "Agents are modular decision-support components, not autonomous enforcement systems.",
        }
