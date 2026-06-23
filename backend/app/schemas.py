"""Pydantic request and response contracts for the AstraFlow API."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


SeverityLabel = Literal["Low", "Medium", "High"]
PriorityLabel = Literal["Low", "Medium", "High", "Unknown"]
Weekday = Literal[
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
]


class AppStatusResponse(BaseModel):
    app_name: str
    status: str


class HealthResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    status: Literal["healthy", "unhealthy"]
    dataset_loaded: bool
    model_loaded: bool
    detail: str | None = None
    modules_available: list[str] = Field(default_factory=list)


class SummaryResponse(BaseModel):
    total_events: int
    planned_events: int
    unplanned_events: int
    road_closure_events: int
    high_severity_events: int
    medium_severity_events: int
    low_severity_events: int


class EventResponse(BaseModel):
    id: str
    event_type: str
    event_cause: str
    latitude: float | None
    longitude: float | None
    corridor: str
    police_station: str
    priority: str
    source: Literal["historical_dataset"] = "historical_dataset"
    requires_road_closure: bool
    risk_score: int = Field(ge=0, le=100)
    severity_label: SeverityLabel
    start_datetime: datetime


class EventsDebugResponse(BaseModel):
    total_rows: int = Field(ge=0)
    valid_coordinate_count: int = Field(ge=0)
    missing_coordinate_count: int = Field(ge=0)
    invalid_coordinate_count: int = Field(ge=0)
    first_5_events_with_coordinates: list[EventResponse]
    random_5_events_with_coordinates: list[EventResponse]
    event_count_by_severity_label: dict[str, int]
    event_count_by_event_type: dict[str, int]


class HotspotItem(BaseModel):
    name: str
    event_count: int = Field(ge=1)


class HotspotsResponse(BaseModel):
    top_corridors: list[HotspotItem]
    top_police_stations: list[HotspotItem]
    top_event_causes: list[HotspotItem]


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    event_type: str = Field(min_length=1, max_length=100)
    event_cause: str = Field(min_length=1, max_length=100)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    corridor: str = Field(min_length=1, max_length=200)
    police_station: str = Field(min_length=1, max_length=200)
    priority: PriorityLabel
    event_hour_ist: int = Field(ge=0, le=23)
    event_day_of_week_ist: Weekday
    event_month_ist: int = Field(ge=1, le=12)
    is_weekend_ist: bool
    is_peak_hour_ist: bool

    @field_validator("event_type", "event_cause", "corridor", "police_station")
    @classmethod
    def reject_blank_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be blank")
        return value


class PredictionExplanationFactor(BaseModel):
    feature: str
    contribution: float
    direction: Literal["increases risk", "decreases risk"]
    human_readable_reason: str


class PredictionExplanation(BaseModel):
    method: Literal["SHAP", "model_contribution_fallback"]
    top_factors: list[PredictionExplanationFactor] = Field(max_length=5)


class PredictionResponse(BaseModel):
    road_closure_probability: float = Field(ge=0, le=1)
    risk_score: int = Field(ge=0, le=100)
    severity_label: SeverityLabel
    estimated_duration_minutes: int = Field(gt=0)
    manpower_required: int = Field(gt=0)
    barricades_required: int = Field(ge=0)
    diversion_required: bool
    ambulance_required: int = Field(ge=0)
    tow_trucks_required: int = Field(ge=0)
    field_supervisor_required: bool
    response_priority_band: Literal["P1 Critical", "P2 High", "P3 Moderate", "P4 Low"]
    action_plan: list[str] = Field(min_length=1, max_length=8)
    prediction_explanation: PredictionExplanation
    historical_similarity: dict[str, Any]


class DemoEventResponse(PredictionResponse):
    id: str
    event_type: str
    event_cause: str
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    corridor: str
    police_station: str
    priority: PriorityLabel
    event_hour_ist: int = Field(ge=0, le=23)
    event_day_of_week_ist: Weekday
    event_month_ist: int = Field(ge=1, le=12)
    is_weekend_ist: bool
    is_peak_hour_ist: bool
    start_datetime: datetime
    source: Literal["demo_simulator"] = "demo_simulator"
    requires_road_closure: None = None


EventListItem = Annotated[
    EventResponse | DemoEventResponse,
    Field(discriminator="source"),
]


class EventsResponse(BaseModel):
    total_available: int = Field(ge=0)
    returned_count: int = Field(ge=0)
    limit: int = Field(ge=1, le=2_000)
    offset: int = Field(ge=0)
    valid_coordinate_count: int = Field(ge=0)
    demo_event_count: int = Field(default=0, ge=0)
    filters_applied: dict[str, str | bool | None]
    events: list[EventListItem]


class ScenarioCompareRequest(BaseModel):
    scenario_a: PredictionRequest
    scenario_b: PredictionRequest


class ScenarioComparison(BaseModel):
    risk_score_delta: int
    closure_probability_delta: float
    duration_delta_minutes: int
    manpower_delta: int
    barricades_delta: int
    higher_risk_scenario: Literal["A", "B", "Equal"]
    summary: str


class ScenarioCompareResponse(BaseModel):
    scenario_a: PredictionResponse
    scenario_b: PredictionResponse
    comparison: ScenarioComparison


class PostEventFeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    event_id: str = Field(min_length=1, max_length=100)
    actual_road_closure: bool
    actual_handling_duration_minutes: float = Field(ge=0, le=1440)
    actual_manpower_used: int = Field(ge=0, le=100)
    actual_barricades_used: int = Field(ge=0, le=100)
    diversion_used: bool
    operator_notes: str = Field(default="", max_length=2000)


class ScenarioPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    plan_name: str = Field(min_length=1, max_length=100)
    manpower_multiplier: float = Field(gt=0, le=3)
    barricade_multiplier: float = Field(gt=0, le=3)
    diversion_strategy: Literal["minimal", "recommended", "aggressive"]


class DigitalTwinSimulationRequest(BaseModel):
    base_event: PredictionRequest
    plans: list[ScenarioPlanRequest] | None = None
