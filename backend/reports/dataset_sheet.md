# Dataset Sheet: Astram Event Data - anonymized

## Role and Composition

Historical event/incident log used for profiling, feature engineering, road-closure model training, and operational dashboard analytics.

| Dataset stage | Rows | Columns |
| --- | ---: | ---: |
| Raw `data/Astram_event_data.csv` | 8,173 | 46 |
| Cleaned `backend/models/clean_events.csv` | 8,173 | 39 |

Important columns are `event_type`, `event_cause`, `latitude`, `longitude`, `corridor`, `police_station`, `priority`, `requires_road_closure`, and `start_datetime`. The prediction target is `requires_road_closure`.

## Missing Data

`map_file`, `comment`, and `meta_data` are 100% missing; `direction` 99.47%; `route_path` 98.32%; `assigned_to_police_id` and `citizen_accident_id` 98.43%; resolved fields about 99.09%; closed fields 61.57%; and `end_datetime` 94.00%. These fields are removed from training or retained only for retrospective analysis where appropriate.

## Distributions

- Event type: 7,706 unplanned; 467 planned.
- Road closure: 676 true; 7,497 false.
- Severity: 1,898 High; 4,391 Medium; 1,884 Low (transparent rule-derived label).

### Top Event Causes

| Cause | Count |
| --- | ---: |
| vehicle_breakdown | 4,896 |
| others | 638 |
| pot_holes | 537 |
| construction | 480 |
| water_logging | 458 |
| accident | 365 |
| tree_fall | 284 |
| road_conditions | 170 |
| congestion | 136 |
| public_event | 84 |

### Top Corridors

| Corridor | Count |
| --- | ---: |
| Non-corridor | 3,124 |
| Mysore Road | 743 |
| Bellary Road 1 | 610 |
| Tumkur Road | 458 |
| Bellary Road 2 | 379 |
| Hosur Road | 298 |
| ORR North 1 | 275 |
| Old Madras Road | 263 |
| Magadi Road | 245 |
| ORR East 1 | 244 |

## Data Quality and Appropriate Use

Vehicle breakdown dominates; planned events are scarce; end timestamps and supporting location fields are incomplete. The dataset can support road-closure prediction, hotspot/corridor/station burden analysis, operational risk scoring, and an event simulator.

It cannot independently support exact traffic speed, congestion delay, queue length, diversion success, manpower optimization, or real-time signal control. It is historical decision-support evidence, not complete traffic truth.

## Decision-Support Features Built On This Dataset

Current implemented modules include ML road-closure prediction, explainable prediction, rule-based operational risk, resource recommendation, ambulance/tow support recommendation, SOP response planning, Scenario Simulation Prototype, Knowledge Graph-Style Event Memory, Feedback Capture Loop, Orchestrated Decision-Support Agents, monitoring, and responsible AI documentation.

The Scenario Simulation Prototype and Knowledge Graph-Style Event Memory are derived from historical event records and transparent rules. They are not measured traffic microsimulation and do not create new ground-truth traffic labels.

## Dashboard and Demo Data Boundary

Official model evaluation uses a chronological split: the first 80% of historical records by event time are used for training and the last 20% for testing. The dashboard presents this historical dataset, while the predictive simulator evaluates user-entered scenarios separately.

Demo-created events are labeled `demo_simulator` and persisted locally in `backend/reports/demo_events.jsonl` for presentation only. They do not become historical observations, supply closure outcomes, or enter training. The MVP does not learn from incoming requests and requires human review of every operational recommendation.
