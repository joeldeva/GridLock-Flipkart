# AstraFlow AI

**Predict. Prioritize. Respond.**

AstraFlow AI is a hybrid traffic-control-room assistant for forecasting event-related road-closure risk and recommending practical manpower, barricading, diversion, and response actions. It combines a trained binary classifier with transparent operational rules, explainability, historical analytics, scenario simulation prototypes, event memory, feedback capture, and lightweight monitoring.

**USP:** AstraFlow AI does not stop at predicting traffic impact. It converts event risk into traffic-police decisions: manpower, barricades, ambulance/tow support, diversion posture, SOP actions, scenario comparison, and post-event feedback capture.

## Problem

Traffic teams receive event reports with limited time to judge operational impact. Historical event data can help operators anticipate closure risk, prioritize incidents, and prepare a response without replacing field judgment.

## Solution

- ML road-closure probability prediction
- Explainable prediction
- Rule-based operational risk, handling-duration estimate, and resources
- Manpower, barricade, ambulance/tow support, diversion, and action-plan guidance
- Event map and historical hotspot dashboard
- Scenario Simulation Prototype for Plan A/B/C comparison
- Knowledge Graph-Style Event Memory
- Feedback Capture Loop for post-event review
- Orchestrated Decision-Support Agents
- Operational KPI proxies and model monitoring
- Responsible-AI model card, dataset sheet, and evaluation summary

## Honest ML Statement

The ML model predicts only `requires_road_closure` probability. Severity, handling duration, manpower, barricades, diversion, and action plans use transparent operational rules because the dataset has no reliable ground-truth labels for those outcomes. `estimated_duration_minutes` is an **operational handling-duration estimate, not a real congestion-delay prediction**.

Official evaluation uses a chronological split: the first 80% of records by event time train the model and the last 20% test it.

Official model version: `logistic-regression-chronological-v1.0`.

## Historical Dashboard and Simulator

The historical dashboard visualizes the cleaned 8,173-record dataset. The predictive simulator is a separate decision-support component that evaluates user-entered scenarios. Simulator records saved with **Save to Demo Dashboard** are labeled `demo_simulator` and stored in Firestore in production or `backend/reports/demo_events.jsonl` locally; they are not government records and do not alter the training dataset.

The MVP does not perform measured traffic microsimulation, automatic continuous retraining, or autonomous enforcement. These are production roadmap items. Predictions remain fixed until an explicit offline model-training run. Traffic officers remain responsible for verifying context and making final traffic-control decisions.

## Technology

**Backend:** Python, FastAPI, Pandas, scikit-learn, joblib, SHAP.  
**Frontend:** React, TypeScript, Vite, Tailwind CSS, imported Stitch UI, Fetch API.

## Project Structure

```text
backend/app/          FastAPI, prediction, explainability, KPI, monitoring services
backend/models/       Clean events, trained pipeline, model feature contract
backend/reports/      Profiles, model card, dataset sheet, evaluation, request logs
backend/scripts/      Profiling, cleaning, training, tests, final validation
data/                 Canonical anonymized source CSV
frontend/             Connected React/Stitch command-center UI
```

## Run Backend

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn backend.app.main:app --reload
```

API documentation: `http://127.0.0.1:8000/docs`

## Run Frontend

```powershell
Set-Location frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Frontend: `http://127.0.0.1:3000`

## Production Deployment

Production uses Firebase Hosting for the Vite SPA, Cloud Run for FastAPI, and Firestore for durable demo-event and monitoring storage.

- Live dashboard: `https://astraflow-gridlock-2026.web.app`
- Production API: `https://astraflow-api-901329046231.asia-south1.run.app`
- API documentation: `https://astraflow-api-901329046231.asia-south1.run.app/docs`

The Cloud Run container is defined by `Dockerfile` and enables Firestore with `ASTRAFLOW_STORAGE_BACKEND=firestore`. Local development continues to use JSONL files by default.

Deploy the backend from the repository root:

```powershell
gcloud run deploy astraflow-api --source . --region asia-south1 --allow-unauthenticated --set-env-vars ASTRAFLOW_STORAGE_BACKEND=firestore --memory 1Gi --cpu 1 --concurrency 20 --project astraflow-gridlock-2026
```

Build and deploy the frontend with the resulting Cloud Run URL:

```powershell
$env:VITE_API_BASE_URL="https://astraflow-api-901329046231.asia-south1.run.app"
Set-Location frontend
npm run build
Set-Location ..
firebase deploy --only hosting --project astraflow-gridlock-2026
```

## API Endpoints

- `GET /` — application status
- `GET /health` — dataset/model health
- `GET /summary` — overview counts
- `GET /events` — filtered map events
- `POST /events/demo-create` — predict and save a labeled local demo event
- `GET /events/demo` — list locally saved demo events
- `DELETE /events/demo` — clear locally saved demo events
- `GET /hotspots` — corridor, station, cause rankings
- `GET /kpis` — labeled operational KPI proxies
- `POST /predict` — probability, rules, action plan, explanation
- `POST /scenario/compare` — side-by-side what-if comparison
- `GET /knowledge-graph/summary` - Knowledge Graph-Style Event Memory summary
- `GET /knowledge-graph/event-memory` - event memory lookup by cause/corridor
- `POST /feedback/post-event` - Feedback Capture Loop record submission
- `GET /feedback/summary` - feedback capture summary
- `POST /digital-twin/simulate` - Scenario Simulation Prototype Plan A/B/C comparison
- `POST /agents/decision` - Orchestrated Decision-Support Agents wrapper
- `GET /model-card` — responsible model documentation
- `GET /dataset-sheet` — dataset scope and limits
- `GET /evaluation-summary` — judge-facing metrics
- `GET /trust` — trust-document availability and responsible-AI notes
- `GET /monitoring/summary` — lightweight model-service monitoring

## Validation

```powershell
python backend/scripts/10_test_explainability.py
python backend/scripts/final_validation.py
Set-Location frontend
npm run lint
npm run build
```

## Responsible Use

AstraFlow is decision support, not automated enforcement. Operators must review local context and may override every recommendation. Predictions must not be treated as legal evidence, measured traffic truth, or standalone public-safety decisions.

## Future Scope

- Live traffic-speed and queue data
- Weather and event crowd-size APIs
- Measured traffic microsimulation
- Offline retraining from approved feedback labels
- Actual manpower, barricade, and diversion outcome labels
- Temporal and city-wide validation

## Pitch-Ready MVP

AstraFlow AI now includes data profiling, cleaning and leakage prevention, a road-closure ML model, prediction explainability, a rule-based operational recommendation engine, ambulance/tow support recommendation, SOP response planning, Scenario Simulation Prototype, Knowledge Graph-Style Event Memory, Feedback Capture Loop, Orchestrated Decision-Support Agents, FastAPI, a connected dashboard, responsible-AI documentation, operational KPI proxies, monitoring, and final acceptance validation.
