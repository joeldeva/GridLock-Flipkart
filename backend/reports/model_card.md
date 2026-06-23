# Model Card: AstraFlow Road Closure Prediction Model

## Purpose and Scope

The model estimates the probability that a reported event may require a road closure. It is decision support for traffic operators and planners, not an automatic enforcement or autonomous road-closure system.

The model predicts road-closure probability, not measured congestion delay.

## Model and Target

- Type: supervised binary classification using a scikit-learn preprocessing/classifier pipeline.
- Selected official model: class-balanced Logistic Regression (`logistic-regression-chronological-v1.0`).
- Target: `requires_road_closure`.

## Features Used

`event_type`, `event_cause`, `latitude`, `longitude`, `corridor`, `police_station`, `priority`, `event_hour_ist`, `event_day_of_week_ist`, `event_month_ist`, `is_weekend_ist`, `is_peak_hour_ist`.

## Features Deliberately Excluded

`closed_by_id`, `closed_datetime`, `end_datetime`, `modified_datetime`, `resolved_at_latitude`, `resolved_at_longitude`, `resolved_by_id`, `resolved_datetime`, `risk_score`, `severity_label`, `status` are excluded because they are post-event, target-derived, or could leak future outcome information.

## Training and Official Evaluation

Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.

Records are sorted by `event_datetime_ist` (6,538 training rows and 1,635 test rows). Both candidate models use `class_weight="balanced"`; preprocessing is learned only from the earlier training period.

| Metric | Chronological test result |
| --- | ---: |
| Accuracy | 0.7419 |
| Precision (`True`) | 0.2166 |
| Recall (`True`) | 0.7535 |
| F1 (`True`) | 0.3365 |
| ROC-AUC | 0.8058 |

Confusion matrix: TN 1,106; FP 387; FN 35; TP 107.

## Dataset Limitations

- Historical event log, not live traffic-sensor data.
- No ground-truth traffic speed, queue length, or congestion-delay labels.
- Road closure is imbalanced: 676 true versus 7,497 false.
- `end_datetime` is too incomplete to support a reliable duration target.
- Location fields are high-cardinality and may encourage geographic memorization.
- One chronological holdout is stronger than a random split but does not replace repeated forward validation across multiple time windows and cities.

## Responsible AI

Human review is required; probability is not a command. Operators may override every output using current field context. Predictions must not be treated as exact traffic truth, legal evidence, or emergency instructions.

## Decision-Support Extensions

The application also includes explainability, rule-based operational risk, ambulance/tow support recommendation, SOP response planning, Scenario Simulation Prototype, Knowledge Graph-Style Event Memory, Feedback Capture Loop, and Orchestrated Decision-Support Agents. These modules consume the model probability and transparent rules; they do not change the official ML target or retrain the model.

The MVP does not perform measured traffic microsimulation, automatic continuous retraining, or autonomous enforcement. These remain production roadmap items.

## System Boundary

The historical dashboard and predictive simulator are separate components. Demo-created events are clearly labeled, persisted locally for presentation only, and never added to model training data. The MVP does not update or retrain the model from incoming events. It supports human-in-the-loop decision-making; traffic officers verify context and retain final authority.
