"""FastAPI application for AstraFlow AI."""

from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from time import perf_counter
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware

from backend.app.data_service import DataServiceError, EventDataService
from backend.app.explainability import explain_prediction
from backend.app.kpi_service import calculate_kpis
from backend.app.monitoring import log_prediction_request, monitoring_summary
from backend.app.prediction_engine import PredictionEngine, PredictionEngineError
from backend.app.schemas import (
    AppStatusResponse,
    DemoEventResponse,
    EventResponse,
    EventsDebugResponse,
    EventsResponse,
    HealthResponse,
    HotspotsResponse,
    PredictionRequest,
    PredictionResponse,
    ScenarioCompareRequest,
    ScenarioCompareResponse,
    SummaryResponse,
)


APP_NAME = "AstraFlow AI"
REPORTS_DIR = Path(__file__).resolve().parents[1] / "reports"
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.data_service = None
    app.state.prediction_engine = None
    app.state.startup_error = None
    try:
        app.state.data_service = EventDataService()
        app.state.prediction_engine = PredictionEngine()
    except (DataServiceError, PredictionEngineError) as error:
        app.state.startup_error = str(error)
        logger.exception("AstraFlow startup failed")
    yield


app = FastAPI(
    title=APP_NAME,
    version="0.1.0",
    description="Event-driven traffic congestion management backend.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_data_service(request: Request) -> EventDataService:
    service = request.app.state.data_service
    if service is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=request.app.state.startup_error or "event data is unavailable",
        )
    return service


def get_prediction_engine(request: Request) -> PredictionEngine:
    engine = request.app.state.prediction_engine
    if engine is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=request.app.state.startup_error or "prediction model is unavailable",
        )
    return engine


def _prediction_result(engine: PredictionEngine, input_data: dict) -> dict:
    result = engine.predict(input_data)
    result["prediction_explanation"] = explain_prediction(engine.prepare_input(input_data))
    return result


def _read_report(filename: str, title: str) -> dict[str, str]:
    path = REPORTS_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"{title} is unavailable")
    return {"title": title, "content": path.read_text(encoding="utf-8")}


@app.get("/", response_model=AppStatusResponse, tags=["System"])
def root() -> AppStatusResponse:
    return AppStatusResponse(app_name=APP_NAME, status="running")


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health(request: Request) -> HealthResponse:
    dataset_loaded = request.app.state.data_service is not None
    model_loaded = request.app.state.prediction_engine is not None
    healthy = dataset_loaded and model_loaded
    return HealthResponse(
        status="healthy" if healthy else "unhealthy",
        dataset_loaded=dataset_loaded,
        model_loaded=model_loaded,
        detail=None if healthy else request.app.state.startup_error,
    )


@app.get("/summary", response_model=SummaryResponse, tags=["Events"])
def summary(
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> SummaryResponse:
    return SummaryResponse(**service.summary())


@app.get("/events", response_model=EventsResponse, tags=["Events"])
def events(
    service: Annotated[EventDataService, Depends(get_data_service)],
    limit: Annotated[int, Query(ge=1, le=2_000)] = 500,
    offset: Annotated[int, Query(ge=0)] = 0,
    severity: Annotated[
        Literal["Low", "Medium", "High"] | None, Query()
    ] = None,
    event_type: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    valid_coordinates_only: Annotated[bool, Query()] = False,
    include_demo_events: Annotated[bool, Query()] = True,
) -> EventsResponse:
    return EventsResponse(
        **service.events(
            limit=limit,
            offset=offset,
            severity=severity,
            event_type=event_type,
            valid_coordinates_only=valid_coordinates_only,
            include_demo_events=include_demo_events,
        )
    )


@app.get("/events/debug", response_model=EventsDebugResponse, tags=["Events"])
def events_debug(
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> EventsDebugResponse:
    return EventsDebugResponse(**service.events_debug())


@app.post("/events/demo-create", response_model=DemoEventResponse, tags=["Events"])
def create_demo_event(
    payload: PredictionRequest,
    service: Annotated[EventDataService, Depends(get_data_service)],
    engine: Annotated[PredictionEngine, Depends(get_prediction_engine)],
) -> DemoEventResponse:
    try:
        now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
        result = _prediction_result(engine, payload.model_dump())
        demo_event = DemoEventResponse(
            **payload.model_dump(),
            **result,
            id=f"demo_{now_ist.strftime('%Y%m%d%H%M%S%f')}",
            start_datetime=now_ist,
            source="demo_simulator",
            requires_road_closure=None,
        )
        service.save_demo_event(demo_event.model_dump(mode="json"))
        return demo_event
    except (DataServiceError, PredictionEngineError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.get("/events/demo", response_model=list[DemoEventResponse], tags=["Events"])
def demo_events(
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> list[DemoEventResponse]:
    return [DemoEventResponse(**event) for event in service.demo_events()]


@app.delete("/events/demo", tags=["Events"])
def clear_demo_events(
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> dict[str, int | str]:
    return {
        "status": "cleared",
        "cleared_count": service.clear_demo_events(),
    }


@app.get(
    "/events/{event_id}",
    response_model=EventResponse | DemoEventResponse,
    tags=["Events"],
)
def event_by_id(
    event_id: str,
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> EventResponse | DemoEventResponse:
    event = service.event_by_id(event_id)
    if event is None:
        raise HTTPException(status_code=404, detail=f"event '{event_id}' was not found")
    if event.get("source") == "demo_simulator":
        return DemoEventResponse(**event)
    return EventResponse(**event)


@app.get("/hotspots", response_model=HotspotsResponse, tags=["Events"])
def hotspots(
    service: Annotated[EventDataService, Depends(get_data_service)],
) -> HotspotsResponse:
    return HotspotsResponse(**service.hotspots())


@app.get("/kpis", tags=["Operations"])
def kpis() -> dict:
    return calculate_kpis()


@app.get("/model-card", tags=["Trust"])
def model_card() -> dict[str, str]:
    return _read_report("model_card.md", "Model Card")


@app.get("/dataset-sheet", tags=["Trust"])
def dataset_sheet() -> dict[str, str]:
    return _read_report("dataset_sheet.md", "Dataset Sheet")


@app.get("/evaluation-summary", tags=["Trust"])
def evaluation_summary() -> dict[str, str]:
    return _read_report("evaluation_summary.md", "Evaluation Summary")


@app.get("/trust", tags=["Trust"])
def trust() -> dict:
    return {
        "model_card_available": (REPORTS_DIR / "model_card.md").is_file(),
        "dataset_sheet_available": (REPORTS_DIR / "dataset_sheet.md").is_file(),
        "evaluation_summary_available": (REPORTS_DIR / "evaluation_summary.md").is_file(),
        "responsible_ai_notes": [
            "Human review is required before operational action.",
            "The ML output is a probability, not an enforcement command.",
            "Handling duration and resources are transparent estimates, not real congestion-delay predictions.",
        ],
    }


@app.get("/monitoring/summary", tags=["System"])
def monitoring() -> dict:
    return monitoring_summary()


@app.post("/predict", response_model=PredictionResponse, tags=["Prediction"])
def predict(
    payload: PredictionRequest,
    engine: Annotated[PredictionEngine, Depends(get_prediction_engine)],
) -> PredictionResponse:
    started = perf_counter()
    try:
        input_data = payload.model_dump()
        result = _prediction_result(engine, input_data)
        log_prediction_request(
            latency_ms=(perf_counter() - started) * 1000,
            status="success",
            probability=result["road_closure_probability"],
            risk_score=result["risk_score"],
            severity_label=result["severity_label"],
        )
        return PredictionResponse(**result)
    except PredictionEngineError as error:
        log_prediction_request(latency_ms=(perf_counter() - started) * 1000, status="error", error=str(error))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)
        ) from error
    except Exception as error:
        log_prediction_request(latency_ms=(perf_counter() - started) * 1000, status="error", error=type(error).__name__)
        logger.exception("Unexpected prediction failure")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="prediction could not be completed",
        ) from error


@app.post("/scenario/compare", response_model=ScenarioCompareResponse, tags=["Prediction"])
def compare_scenarios(
    payload: ScenarioCompareRequest,
    engine: Annotated[PredictionEngine, Depends(get_prediction_engine)],
) -> ScenarioCompareResponse:
    result_a = _prediction_result(engine, payload.scenario_a.model_dump())
    result_b = _prediction_result(engine, payload.scenario_b.model_dump())
    risk_delta = result_a["risk_score"] - result_b["risk_score"]
    probability_delta = result_a["road_closure_probability"] - result_b["road_closure_probability"]
    if risk_delta > 0 or (risk_delta == 0 and probability_delta > 0):
        higher = "A"
    elif risk_delta < 0 or (risk_delta == 0 and probability_delta < 0):
        higher = "B"
    else:
        higher = "Equal"
    summary = (
        "Both scenarios have equivalent modeled risk."
        if higher == "Equal"
        else f"Scenario {higher} is higher risk based on operational score and closure probability."
    )
    return ScenarioCompareResponse(
        scenario_a=PredictionResponse(**result_a),
        scenario_b=PredictionResponse(**result_b),
        comparison={
            "risk_score_delta": risk_delta,
            "closure_probability_delta": round(probability_delta, 4),
            "duration_delta_minutes": result_a["estimated_duration_minutes"] - result_b["estimated_duration_minutes"],
            "manpower_delta": result_a["manpower_required"] - result_b["manpower_required"],
            "barricades_delta": result_a["barricades_required"] - result_b["barricades_required"],
            "higher_risk_scenario": higher,
            "summary": summary,
        },
    )
