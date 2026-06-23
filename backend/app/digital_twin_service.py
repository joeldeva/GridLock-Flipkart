"""Digital-twin-lite scenario simulation prototype for AstraFlow."""

from __future__ import annotations

from typing import Any, Mapping, Sequence

from backend.app.prediction_engine import PredictionEngine


DEFAULT_PLANS = [
    {
        "plan_name": "Plan A: Lowest Cost",
        "manpower_multiplier": 0.8,
        "barricade_multiplier": 0.8,
        "diversion_strategy": "minimal",
    },
    {
        "plan_name": "Plan B: Balanced Response",
        "manpower_multiplier": 1.0,
        "barricade_multiplier": 1.0,
        "diversion_strategy": "recommended",
    },
    {
        "plan_name": "Plan C: Maximum Safety",
        "manpower_multiplier": 1.25,
        "barricade_multiplier": 1.25,
        "diversion_strategy": "aggressive",
    },
]


class DigitalTwinService:
    """Rule-based scenario comparison, not traffic microsimulation."""

    def __init__(self, engine: PredictionEngine | None = None) -> None:
        self.engine = engine or PredictionEngine()

    def simulate(
        self, base_event: Mapping[str, Any], plans: Sequence[Mapping[str, Any]] | None = None
    ) -> dict[str, Any]:
        base_prediction = self.engine.predict(base_event)
        plan_inputs = list(plans) if plans else DEFAULT_PLANS
        plan_results = [
            self._simulate_plan(base_prediction, plan, index)
            for index, plan in enumerate(plan_inputs, start=1)
        ]
        ranked = sorted(
            plan_results,
            key=lambda item: (
                -item["estimated_safety_score"],
                item["estimated_congestion_risk_after_plan"],
                item["estimated_operational_cost_score"],
            ),
        )
        for rank, item in enumerate(ranked, start=1):
            item["rank"] = rank
        ordered = sorted(ranked, key=lambda item: item["rank"])
        recommended = ordered[0] if ordered else None
        return {
            "simulation_type": "digital_twin_lite_scenario_simulation",
            "disclaimer": "Prototype scenario comparison, not measured traffic microsimulation.",
            "base_prediction": base_prediction,
            "plans": ordered,
            "recommended_plan": recommended,
            "summary": self._summary(recommended),
        }

    @staticmethod
    def _simulate_plan(
        base_prediction: Mapping[str, Any], plan: Mapping[str, Any], index: int
    ) -> dict[str, Any]:
        manpower_multiplier = float(plan.get("manpower_multiplier", 1.0))
        barricade_multiplier = float(plan.get("barricade_multiplier", 1.0))
        strategy = str(plan.get("diversion_strategy", "recommended"))
        manpower = max(1, round(base_prediction["manpower_required"] * manpower_multiplier))
        barricades = max(0, round(base_prediction["barricades_required"] * barricade_multiplier))
        base_risk = float(base_prediction["risk_score"])

        strategy_factor = {"minimal": 0.95, "recommended": 0.78, "aggressive": 0.62}.get(
            strategy, 0.82
        )
        resource_factor = max(0.55, 1.0 - ((manpower_multiplier + barricade_multiplier - 2.0) * 0.12))
        residual_risk = round(max(5.0, min(100.0, base_risk * strategy_factor * resource_factor)), 2)
        cost = round(min(100.0, manpower * 8 + barricades * 6 + base_prediction["ambulance_required"] * 12 + base_prediction["tow_trucks_required"] * 10), 2)
        safety = round(max(0.0, min(100.0, 100 - residual_risk + (8 if strategy == "aggressive" else 0))), 2)
        resource_load = round(min(100.0, manpower * 10 + barricades * 8), 2)

        pros = ["Clear operational posture", "Uses existing prediction and resource rules"]
        cons = ["Prototype estimate only; field conditions can override the plan"]
        if strategy == "minimal":
            pros.append("Lower resource load")
            cons.append("Higher residual congestion risk")
        elif strategy == "aggressive":
            pros.append("Higher safety buffer")
            cons.append("Higher resource cost")
        else:
            pros.append("Balances safety and resource use")

        return {
            "plan_name": str(plan.get("plan_name", f"Plan {index}")),
            "manpower": manpower,
            "barricades": barricades,
            "ambulance_required": int(base_prediction["ambulance_required"]),
            "tow_trucks_required": int(base_prediction["tow_trucks_required"]),
            "estimated_operational_cost_score": cost,
            "estimated_congestion_risk_after_plan": residual_risk,
            "estimated_safety_score": safety,
            "resource_load_score": resource_load,
            "pros": pros,
            "cons": cons,
            "rank": index,
        }

    @staticmethod
    def _summary(recommended: Mapping[str, Any] | None) -> str:
        if not recommended:
            return "No plan could be evaluated."
        return (
            f"{recommended['plan_name']} is recommended because it provides the best "
            "prototype balance of residual risk, safety score, and resource load."
        )
