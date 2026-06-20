"""Train and compare model-safe road-closure classifiers for AstraFlow AI."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"
DEFAULT_MODEL = PROJECT_ROOT / "backend" / "models" / "road_closure_model.joblib"
DEFAULT_REPORT = PROJECT_ROOT / "backend" / "reports" / "model_training_report.md"
DEFAULT_EVALUATION_SUMMARY = PROJECT_ROOT / "backend" / "reports" / "evaluation_summary.md"
DEFAULT_MODEL_CARD = PROJECT_ROOT / "backend" / "reports" / "model_card.md"
DEFAULT_FEATURES = PROJECT_ROOT / "backend" / "models" / "model_features.json"

TARGET = "requires_road_closure"
RANDOM_STATE = 42
TEST_SIZE = 0.20

SAFE_FEATURES = [
    "event_type",
    "event_cause",
    "latitude",
    "longitude",
    "corridor",
    "police_station",
    "priority",
    "event_hour_ist",
    "event_day_of_week_ist",
    "event_month_ist",
    "is_weekend_ist",
    "is_peak_hour_ist",
]

CATEGORICAL_FEATURES = [
    "event_type",
    "event_cause",
    "corridor",
    "police_station",
    "priority",
    "event_day_of_week_ist",
    "is_weekend_ist",
    "is_peak_hour_ist",
]

NUMERIC_FEATURES = [
    "latitude",
    "longitude",
    "event_hour_ist",
    "event_month_ist",
]

FORBIDDEN_FEATURES = {
    "risk_score",
    "severity_label",
    "end_datetime",
    "status",
    "closed_datetime",
    "resolved_datetime",
    "resolved_at_latitude",
    "resolved_at_longitude",
    "closed_by_id",
    "resolved_by_id",
    "modified_datetime",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Train road-closure models using only approved event-time features."
    )
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--model-output", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument(
        "--evaluation-summary", type=Path, default=DEFAULT_EVALUATION_SUMMARY
    )
    parser.add_argument("--model-card", type=Path, default=DEFAULT_MODEL_CARD)
    parser.add_argument("--features-output", type=Path, default=DEFAULT_FEATURES)
    return parser.parse_args()


def normalize_target(series: pd.Series) -> pd.Series:
    if pd.api.types.is_bool_dtype(series):
        target = series.astype("boolean")
    else:
        normalized = series.astype("string").str.strip().str.lower()
        target = normalized.map(
            {
                "true": True,
                "1": True,
                "yes": True,
                "false": False,
                "0": False,
                "no": False,
            }
        ).astype("boolean")

    if target.isna().any():
        raise ValueError(f"{TARGET} contains missing or unsupported values")
    if target.nunique() != 2:
        raise ValueError(f"{TARGET} must contain exactly two classes")
    return target.astype(bool)


def build_preprocessor() -> ColumnTransformer:
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            (
                "encoder",
                OneHotEncoder(
                    handle_unknown="ignore",
                    min_frequency=2,
                    sparse_output=True,
                ),
            ),
        ]
    )
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("categorical", categorical_pipeline, CATEGORICAL_FEATURES),
            ("numeric", numeric_pipeline, NUMERIC_FEATURES),
        ],
        remainder="drop",
    )


def build_models() -> dict[str, Pipeline]:
    return {
        "Logistic Regression": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                (
                    "classifier",
                    LogisticRegression(
                        class_weight="balanced",
                        max_iter=2_000,
                        random_state=RANDOM_STATE,
                    ),
                ),
            ]
        ),
        "Random Forest": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                (
                    "classifier",
                    RandomForestClassifier(
                        n_estimators=300,
                        max_depth=12,
                        min_samples_leaf=5,
                        max_features="sqrt",
                        class_weight="balanced",
                        random_state=RANDOM_STATE,
                        n_jobs=-1,
                    ),
                ),
            ]
        ),
    }


def evaluate_model(
    model: Pipeline,
    x_train: pd.DataFrame,
    y_train: pd.Series,
    x_test: pd.DataFrame,
    y_test: pd.Series,
) -> dict[str, object]:
    predictions = model.predict(x_test)
    probabilities = model.predict_proba(x_test)[:, 1]
    train_predictions = model.predict(x_train)

    return {
        "accuracy": accuracy_score(y_test, predictions),
        "precision": precision_score(y_test, predictions, pos_label=True, zero_division=0),
        "recall": recall_score(y_test, predictions, pos_label=True, zero_division=0),
        "f1": f1_score(y_test, predictions, pos_label=True, zero_division=0),
        "roc_auc": roc_auc_score(y_test, probabilities),
        "train_f1": f1_score(y_train, train_predictions, pos_label=True, zero_division=0),
        "confusion_matrix": confusion_matrix(
            y_test, predictions, labels=[False, True]
        ).tolist(),
    }


def metrics_table(results: dict[str, dict[str, object]]) -> str:
    rows = [
        "| Model | Accuracy | Precision (True) | Recall (True) | F1 (True) | ROC-AUC | Train F1 | F1 gap |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for name, metrics in results.items():
        gap = float(metrics["train_f1"]) - float(metrics["f1"])
        rows.append(
            f"| {name} | {metrics['accuracy']:.4f} | {metrics['precision']:.4f} | "
            f"{metrics['recall']:.4f} | {metrics['f1']:.4f} | {metrics['roc_auc']:.4f} | "
            f"{metrics['train_f1']:.4f} | {gap:+.4f} |"
        )
    return "\n".join(rows)


def confusion_matrix_section(name: str, matrix: list[list[int]]) -> list[str]:
    true_negative, false_positive = matrix[0]
    false_negative, true_positive = matrix[1]
    return [
        f"### {name}",
        "",
        "| Actual / Predicted | No closure | Road closure |",
        "| --- | ---: | ---: |",
        f"| No closure | {true_negative:,} | {false_positive:,} |",
        f"| Road closure | {false_negative:,} | {true_positive:,} |",
        "",
    ]


def build_report(
    dataset_path: Path,
    model_path: Path,
    row_count: int,
    train_count: int,
    test_count: int,
    target_counts: pd.Series,
    results: dict[str, dict[str, object]],
    best_model_name: str,
    time_column: str,
    train_period: tuple[pd.Timestamp, pd.Timestamp],
    test_period: tuple[pd.Timestamp, pd.Timestamp],
    random_audit: dict[str, object],
    audit_is_similar: bool,
) -> str:
    positive_count = int(target_counts.get(True, 0))
    negative_count = int(target_counts.get(False, 0))
    lines = [
        "# AstraFlow Road-Closure Model Training Report",
        "",
        f"- Generated: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"- Dataset: `{dataset_path}`",
        f"- Saved model: `{model_path}`",
        f"- Rows: **{row_count:,}**",
        f"- Training rows: **{train_count:,}**",
        f"- Test rows: **{test_count:,}**",
        "- Split: **chronological 80/20 holdout**",
        f"- Time field: `{time_column}`",
        f"- Training period: **{train_period[0].isoformat()} to {train_period[1].isoformat()}**",
        f"- Test period: **{test_period[0].isoformat()} to {test_period[1].isoformat()}**",
        f"- Target distribution: **{negative_count:,} no closure**, **{positive_count:,} road closure**",
        "",
        "## Model-Safe Features",
        "",
        *(f"- `{feature}`" for feature in SAFE_FEATURES),
        "",
        "Only the features above were passed into each pipeline. `risk_score`, `severity_label`, `end_datetime`, and other post-event fields were not used.",
        "",
        "## Test Metrics",
        "",
        "Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.",
        "",
        metrics_table(results),
        "",
        "Precision, recall, and F1 use `requires_road_closure=True` as the positive class. Train F1 and the train-test F1 gap are included as an overfitting check.",
        "",
        "## Confusion Matrices",
        "",
    ]
    for name, metrics in results.items():
        lines.extend(confusion_matrix_section(name, metrics["confusion_matrix"]))

    best = results[best_model_name]
    lines.extend(
        [
            "## Selected Model",
            "",
            f"**{best_model_name}** was selected primarily by positive-class recall, followed by positive-class F1 and ROC-AUC.",
            "",
            f"- F1: **{best['f1']:.4f}**",
            f"- Recall: **{best['recall']:.4f}**",
            f"- Precision: **{best['precision']:.4f}**",
            f"- ROC-AUC: **{best['roc_auc']:.4f}**",
            "",
            "## Secondary Random-Split Audit",
            "",
            "This audit is secondary and is not the official reported result. It uses an 80/20 stratified random split only to compare methodology sensitivity.",
            "",
            "| Accuracy | Precision (True) | Recall (True) | F1 (True) | ROC-AUC |",
            "| ---: | ---: | ---: | ---: | ---: |",
            f"| {random_audit['accuracy']:.4f} | {random_audit['precision']:.4f} | {random_audit['recall']:.4f} | {random_audit['f1']:.4f} | {random_audit['roc_auc']:.4f} |",
            "",
            *( ["The chronological audit produced similar performance to the random split, suggesting that the previous random split did not materially inflate performance.", ""] if audit_is_similar else [] ),
            "## Overfitting Controls",
            "",
            "Preprocessing is fit only on the earlier training period. Logistic regression uses regularization, while the random forest limits depth, leaf size, and per-split feature count. The later chronological test period provides the official comparison; no test-set tuning was performed.",
            "",
            "## Limitation",
            "",
            "The model predicts road-closure probability, not measured congestion delay.",
        ]
    )
    return "\n".join(lines).rstrip() + "\n"


def build_evaluation_summary(
    best_model_name: str,
    metrics: dict[str, object],
    time_column: str,
    train_count: int,
    test_count: int,
    audit_is_similar: bool,
) -> str:
    tn, fp = metrics["confusion_matrix"][0]
    fn, tp = metrics["confusion_matrix"][1]
    similarity_note = (
        "\nThe chronological audit produced similar performance to the random split, "
        "suggesting that the previous random split did not materially inflate performance.\n"
        if audit_is_similar
        else ""
    )
    return f"""# AstraFlow Evaluation Summary

## What Was Evaluated

Binary prediction of `requires_road_closure`, selected because it is an observed label in the event log. Severity, duration, staffing, barricades, diversion, and action plans remain transparent operational rules because reliable ground-truth targets are unavailable for them.

## Official Evaluation Method

Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.

Records were sorted by `{time_column}`. The training set contains {train_count:,} earlier events and the test set contains {test_count:,} later events. Random-split results are secondary audit information only.

Official model version: `logistic-regression-chronological-v1.0`.

## Selected Model Results

| Metric | {best_model_name} |
| --- | ---: |
| Accuracy | {metrics['accuracy']:.4f} |
| Precision (`True`) | {metrics['precision']:.4f} |
| Recall (`True`) | {metrics['recall']:.4f} |
| F1 (`True`) | {metrics['f1']:.4f} |
| ROC-AUC | {metrics['roc_auc']:.4f} |

Confusion matrix: TN {tn:,}; FP {fp:,}; FN {fn:,}; TP {tp:,}.
{similarity_note}
## Controls and Limitations

The pipeline uses class-balanced models, train-period-only preprocessing, explicit leakage removal, and no target-derived inputs. Explainability uses Tree SHAP with a deterministic model-contribution fallback.

The model predicts road-closure probability, not measured congestion delay. AstraFlow is a hybrid decision-support system: ML estimates closure probability, while a transparent rule engine produces operational guidance that requires human review.

## Historical and Demo Separation

The historical dashboard reports cleaned dataset records. The predictive simulator is separate, and any demo-created event is labeled and persisted locally for presentation only. Demo events do not update the historical dataset or retrain the model. The MVP uses a fixed trained pipeline and supports human-in-the-loop decisions by traffic officers.
"""


def build_model_card(
    best_model_name: str,
    metrics: dict[str, object],
    time_column: str,
    train_count: int,
    test_count: int,
) -> str:
    tn, fp = metrics["confusion_matrix"][0]
    fn, tp = metrics["confusion_matrix"][1]
    return f"""# Model Card: AstraFlow Road Closure Prediction Model

## Purpose and Scope

The model estimates the probability that a reported event may require a road closure. It is decision support for traffic operators and planners, not an automatic enforcement or autonomous road-closure system.

The model predicts road-closure probability, not measured congestion delay.

## Model and Target

- Type: supervised binary classification using a scikit-learn preprocessing/classifier pipeline.
- Selected official model: class-balanced {best_model_name} (`logistic-regression-chronological-v1.0`).
- Target: `requires_road_closure`.

## Features Used

{', '.join(f'`{feature}`' for feature in SAFE_FEATURES)}.

## Features Deliberately Excluded

{', '.join(f'`{feature}`' for feature in sorted(FORBIDDEN_FEATURES))} are excluded because they are post-event, target-derived, or could leak future outcome information.

## Training and Official Evaluation

Official evaluation uses chronological split: first 80% of records by event time for training, last 20% for testing.

Records are sorted by `{time_column}` ({train_count:,} training rows and {test_count:,} test rows). Both candidate models use `class_weight="balanced"`; preprocessing is learned only from the earlier training period.

| Metric | Chronological test result |
| --- | ---: |
| Accuracy | {metrics['accuracy']:.4f} |
| Precision (`True`) | {metrics['precision']:.4f} |
| Recall (`True`) | {metrics['recall']:.4f} |
| F1 (`True`) | {metrics['f1']:.4f} |
| ROC-AUC | {metrics['roc_auc']:.4f} |

Confusion matrix: TN {tn:,}; FP {fp:,}; FN {fn:,}; TP {tp:,}.

## Dataset Limitations

- Historical event log, not live traffic-sensor data.
- No ground-truth traffic speed, queue length, or congestion-delay labels.
- Road closure is imbalanced: 676 true versus 7,497 false.
- `end_datetime` is too incomplete to support a reliable duration target.
- Location fields are high-cardinality and may encourage geographic memorization.
- One chronological holdout is stronger than a random split but does not replace repeated forward validation across multiple time windows and cities.

## Responsible AI

Human review is required; probability is not a command. Operators may override every output using current field context. Predictions must not be treated as exact traffic truth, legal evidence, or emergency instructions.

## System Boundary

The historical dashboard and predictive simulator are separate components. Demo-created events are clearly labeled, persisted locally for presentation only, and never added to model training data. The MVP does not update or retrain the model from incoming events. It supports human-in-the-loop decision-making; traffic officers verify context and retain final authority.
"""


def main() -> int:
    args = parse_args()
    dataset_path = args.dataset.expanduser().resolve()
    model_path = args.model_output.expanduser().resolve()
    report_path = args.report.expanduser().resolve()
    evaluation_summary_path = args.evaluation_summary.expanduser().resolve()
    model_card_path = args.model_card.expanduser().resolve()
    features_path = args.features_output.expanduser().resolve()

    if not dataset_path.is_file():
        print(f"Error: dataset not found at '{dataset_path}'.", file=sys.stderr)
        return 1

    try:
        dataframe = pd.read_csv(dataset_path, low_memory=False)
        time_column = (
            "event_datetime_ist"
            if "event_datetime_ist" in dataframe.columns
            else "start_datetime"
        )
        required = set(SAFE_FEATURES) | {TARGET, time_column}
        missing = sorted(required.difference(dataframe.columns))
        if missing:
            raise ValueError(f"missing required columns: {', '.join(missing)}")
        if set(SAFE_FEATURES) & FORBIDDEN_FEATURES:
            raise RuntimeError("safe feature configuration contains leakage columns")

        dataframe["_event_time"] = pd.to_datetime(
            dataframe[time_column], errors="coerce", utc=True
        )
        invalid_time_count = int(dataframe["_event_time"].isna().sum())
        if invalid_time_count:
            raise ValueError(
                f"{time_column} contains {invalid_time_count} invalid or missing values"
            )

        dataframe = dataframe.sort_values("_event_time", kind="mergesort").reset_index(
            drop=True
        )
        split_index = int(len(dataframe) * (1 - TEST_SIZE))
        if split_index <= 0 or split_index >= len(dataframe):
            raise ValueError("dataset is too small for an 80/20 chronological split")

        features = dataframe.loc[:, SAFE_FEATURES].copy()
        target = normalize_target(dataframe[TARGET])
        x_train = features.iloc[:split_index].copy()
        x_test = features.iloc[split_index:].copy()
        y_train = target.iloc[:split_index].copy()
        y_test = target.iloc[split_index:].copy()
        train_times = dataframe["_event_time"].iloc[:split_index]
        test_times = dataframe["_event_time"].iloc[split_index:]
        if y_train.nunique() != 2 or y_test.nunique() != 2:
            raise ValueError("both chronological partitions must contain both target classes")

        # This random split is retained only as a secondary methodology audit.
        audit_x_train, audit_x_test, audit_y_train, audit_y_test = train_test_split(
            features,
            target,
            test_size=TEST_SIZE,
            stratify=target,
            random_state=RANDOM_STATE,
        )

        models = build_models()
        results: dict[str, dict[str, object]] = {}
        for name, model in models.items():
            print(f"Training {name}...")
            model.fit(x_train, y_train)
            results[name] = evaluate_model(model, x_train, y_train, x_test, y_test)

        best_model_name = max(
            results,
            key=lambda name: (
                results[name]["recall"],
                results[name]["f1"],
                results[name]["roc_auc"],
            ),
        )

        audit_model = build_models()[best_model_name]
        audit_model.fit(audit_x_train, audit_y_train)
        random_audit = evaluate_model(
            audit_model,
            audit_x_train,
            audit_y_train,
            audit_x_test,
            audit_y_test,
        )
        official_metrics = results[best_model_name]
        audit_is_similar = all(
            abs(float(official_metrics[metric]) - float(random_audit[metric])) <= limit
            for metric, limit in {"recall": 0.10, "f1": 0.10, "roc_auc": 0.05}.items()
        )

        model_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        evaluation_summary_path.parent.mkdir(parents=True, exist_ok=True)
        model_card_path.parent.mkdir(parents=True, exist_ok=True)
        features_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(models[best_model_name], model_path)
        features_path.write_text(
            json.dumps(SAFE_FEATURES, indent=2) + "\n", encoding="utf-8"
        )
        report_path.write_text(
            build_report(
                dataset_path=dataset_path,
                model_path=model_path,
                row_count=len(dataframe),
                train_count=len(x_train),
                test_count=len(x_test),
                target_counts=target.value_counts(),
                results=results,
                best_model_name=best_model_name,
                time_column=time_column,
                train_period=(train_times.iloc[0], train_times.iloc[-1]),
                test_period=(test_times.iloc[0], test_times.iloc[-1]),
                random_audit=random_audit,
                audit_is_similar=audit_is_similar,
            ),
            encoding="utf-8",
        )
        evaluation_summary_path.write_text(
            build_evaluation_summary(
                best_model_name=best_model_name,
                metrics=official_metrics,
                time_column=time_column,
                train_count=len(x_train),
                test_count=len(x_test),
                audit_is_similar=audit_is_similar,
            ),
            encoding="utf-8",
        )
        model_card_path.write_text(
            build_model_card(
                best_model_name=best_model_name,
                metrics=official_metrics,
                time_column=time_column,
                train_count=len(x_train),
                test_count=len(x_test),
            ),
            encoding="utf-8",
        )
    except (OSError, UnicodeError, ValueError, RuntimeError) as error:
        print(f"Error: model training failed: {error}", file=sys.stderr)
        return 1

    print(f"Selected model: {best_model_name}")
    print("Official split: chronological first 80% train / last 20% test")
    print(
        "Official metrics: "
        f"accuracy={official_metrics['accuracy']:.4f}, "
        f"recall_true={official_metrics['recall']:.4f}, "
        f"f1_true={official_metrics['f1']:.4f}, "
        f"roc_auc={official_metrics['roc_auc']:.4f}"
    )
    print(f"Official confusion matrix: {official_metrics['confusion_matrix']}")
    print(f"Model saved to: {model_path}")
    print(f"Metrics report saved to: {report_path}")
    print(f"Evaluation summary saved to: {evaluation_summary_path}")
    print(f"Model card saved to: {model_card_path}")
    print(f"Feature list saved to: {features_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
