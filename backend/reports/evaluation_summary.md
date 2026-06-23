# AstraFlow Evaluation Summary

## What Was Evaluated

Binary prediction of `requires_road_closure`, selected because it is an observed label in the event log. Severity, duration, staffing, barricades, diversion, and action plans remain transparent operational rules because reliable ground-truth targets are unavailable for them.

## Official Evaluation Method

Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.

Records were sorted by `event_datetime_ist`. The training set contains 6,538 earlier events and the test set contains 1,635 later events. Random-split results are secondary audit information only.

Official model version: `logistic-regression-chronological-v1.0`.

## Selected Model Results

| Metric | Logistic Regression |
| --- | ---: |
| Accuracy | 0.7419 |
| Precision (`True`) | 0.2166 |
| Recall (`True`) | 0.7535 |
| F1 (`True`) | 0.3365 |
| ROC-AUC | 0.8058 |

Confusion matrix: TN 1,106; FP 387; FN 35; TP 107.

## Controls and Limitations

The pipeline uses class-balanced models, train-period-only preprocessing, explicit leakage removal, and no target-derived inputs. Explainability uses Tree SHAP with a deterministic model-contribution fallback.

The model predicts road-closure probability, not measured congestion delay. AstraFlow is a hybrid decision-support system: ML estimates closure probability, while a transparent rule engine produces operational guidance that requires human review.

## Product Extensions

AstraFlow exposes the model through a wider decision-support workflow: explainability, rule-based operational risk, resource recommendation, ambulance/tow support recommendation, SOP response planning, Scenario Simulation Prototype, Knowledge Graph-Style Event Memory, Feedback Capture Loop, Orchestrated Decision-Support Agents, monitoring, and responsible AI documentation.

These extensions are not additional trained targets. The MVP does not perform measured traffic microsimulation, automatic continuous retraining, or autonomous enforcement.

## Historical and Demo Separation

The historical dashboard reports cleaned dataset records. The predictive simulator is separate, and any demo-created event is labeled and persisted locally for presentation only. Demo events do not update the historical dataset or retrain the model. The MVP uses a fixed trained pipeline and supports human-in-the-loop decisions by traffic officers.
