# AstraFlow Road-Closure Model Training Report

- Generated: 2026-06-20T04:21:54+00:00
- Dataset: `C:\Users\devaj\OneDrive\Documents\Flipkart Gridlock\backend\models\clean_events.csv`
- Saved model: `C:\Users\devaj\OneDrive\Documents\Flipkart Gridlock\backend\models\road_closure_model.joblib`
- Rows: **8,173**
- Training rows: **6,538**
- Test rows: **1,635**
- Split: **chronological 80/20 holdout**
- Time field: `event_datetime_ist`
- Training period: **2023-11-09T19:24:48.154000+00:00 to 2024-03-15T00:28:23.433000+00:00**
- Test period: **2024-03-15T00:32:50.155000+00:00 to 2024-04-08T17:11:42.780000+00:00**
- Target distribution: **7,497 no closure**, **676 road closure**

## Model-Safe Features

- `event_type`
- `event_cause`
- `latitude`
- `longitude`
- `corridor`
- `police_station`
- `priority`
- `event_hour_ist`
- `event_day_of_week_ist`
- `event_month_ist`
- `is_weekend_ist`
- `is_peak_hour_ist`

Only the features above were passed into each pipeline. `risk_score`, `severity_label`, `end_datetime`, and other post-event fields were not used.

## Test Metrics

Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.

| Model | Accuracy | Precision (True) | Recall (True) | F1 (True) | ROC-AUC | Train F1 | F1 gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.7419 | 0.2166 | 0.7535 | 0.3365 | 0.8058 | 0.3432 | +0.0067 |
| Random Forest | 0.8489 | 0.3256 | 0.6901 | 0.4424 | 0.8453 | 0.5160 | +0.0736 |

Precision, recall, and F1 use `requires_road_closure=True` as the positive class. Train F1 and the train-test F1 gap are included as an overfitting check.

## Confusion Matrices

### Logistic Regression

| Actual / Predicted | No closure | Road closure |
| --- | ---: | ---: |
| No closure | 1,106 | 387 |
| Road closure | 35 | 107 |

### Random Forest

| Actual / Predicted | No closure | Road closure |
| --- | ---: | ---: |
| No closure | 1,290 | 203 |
| Road closure | 44 | 98 |

## Selected Model

**Logistic Regression** was selected primarily by positive-class recall, followed by positive-class F1 and ROC-AUC.

- F1: **0.3365**
- Recall: **0.7535**
- Precision: **0.2166**
- ROC-AUC: **0.8058**

## Secondary Random-Split Audit

This audit is secondary and is not the official reported result. It uses an 80/20 stratified random split only to compare methodology sensitivity.

| Accuracy | Precision (True) | Recall (True) | F1 (True) | ROC-AUC |
| ---: | ---: | ---: | ---: | ---: |
| 0.8073 | 0.2429 | 0.6296 | 0.3505 | 0.7837 |

## Overfitting Controls

Preprocessing is fit only on the earlier training period. Logistic regression uses regularization, while the random forest limits depth, leaf size, and per-split feature count. The later chronological test period provides the official comparison; no test-set tuning was performed.

## Limitation

The model predicts road-closure probability, not measured congestion delay.
