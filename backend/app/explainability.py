"""Local explanations for the saved AstraFlow road-closure classifier."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Mapping

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression

from backend.app.prediction_engine import DEFAULT_FEATURES_PATH, DEFAULT_MODEL_PATH


TOP_FACTOR_COUNT = 5


@lru_cache(maxsize=1)
def _load_artifacts() -> tuple[Any, list[str]]:
    model = joblib.load(DEFAULT_MODEL_PATH)
    features = json.loads(Path(DEFAULT_FEATURES_PATH).read_text(encoding="utf-8"))
    return model, features


@lru_cache(maxsize=1)
def _load_shap_explainer() -> Any:
    import shap

    model, _ = _load_artifacts()
    return shap.TreeExplainer(model.named_steps["classifier"])


def _positive_class_index(classifier: Any) -> int:
    classes = list(classifier.classes_)
    return classes.index(True)


def _feature_label(transformed_name: str, source_features: list[str]) -> str:
    name = transformed_name.split("__", maxsplit=1)[-1]
    for feature in sorted(source_features, key=len, reverse=True):
        prefix = f"{feature}_"
        if name.startswith(prefix):
            value = name[len(prefix) :]
            if value in {"True", "False"}:
                value = value.lower()
            return f"{feature}={value}"
    return name


def _human_readable_reason(feature_label: str, contribution: float) -> str:
    feature, _, value = feature_label.partition("=")
    movement = "upward" if contribution >= 0 else "downward"
    readable_value = value.replace("_", " ") if value else "the submitted value"
    reasons = {
        "event_type": f"The {readable_value} event type pushes the model's closure estimate {movement}.",
        "event_cause": f"The {readable_value} event cause shifts the model's closure estimate {movement}.",
        "corridor": f"Historical patterns for {readable_value} move the model estimate {movement}.",
        "police_station": f"Events associated with {readable_value} move the model estimate {movement}.",
        "priority": f"The submitted {readable_value} priority moves the model estimate {movement}.",
        "event_hour_ist": f"The event hour, relative to the training distribution, moves the estimate {movement}.",
        "event_day_of_week_ist": f"The submitted weekday moves the model estimate {movement}.",
        "event_month_ist": f"The event month moves the model estimate {movement}.",
        "is_weekend_ist": f"The weekend indicator moves the model estimate {movement}.",
        "is_peak_hour_ist": f"The peak-hour indicator moves the model estimate {movement}.",
        "latitude": f"The event latitude moves the model estimate {movement} based on learned spatial patterns.",
        "longitude": f"The event longitude moves the model estimate {movement} based on learned spatial patterns.",
    }
    return reasons.get(
        feature,
        f"This submitted feature moves the model's road-closure estimate {movement}.",
    )


def _format_factors(
    transformed_names: np.ndarray,
    transformed_values: np.ndarray,
    contributions: np.ndarray,
    source_features: list[str],
) -> list[dict[str, Any]]:
    active_indices = np.flatnonzero(np.abs(transformed_values) > 1e-12)
    ranked = sorted(
        active_indices,
        key=lambda index: abs(float(contributions[index])),
        reverse=True,
    )[:TOP_FACTOR_COUNT]

    factors = []
    for index in ranked:
        contribution = float(contributions[index])
        label = _feature_label(str(transformed_names[index]), source_features)
        factors.append(
            {
                "feature": label,
                "contribution": round(contribution, 4),
                "direction": "increases risk" if contribution >= 0 else "decreases risk",
                "human_readable_reason": _human_readable_reason(label, contribution),
            }
        )
    return factors


def _shap_contributions(
    classifier: Any,
    transformed_values: np.ndarray,
) -> np.ndarray:
    if not isinstance(classifier, RandomForestClassifier):
        raise TypeError("Tree SHAP is only used for the saved tree classifier")

    explanation = _load_shap_explainer()(
        transformed_values.reshape(1, -1), check_additivity=False
    )
    values = np.asarray(explanation.values)
    positive_index = _positive_class_index(classifier)
    if values.ndim == 3:
        return values[0, :, positive_index]
    if values.ndim == 2:
        return values[0]
    raise ValueError(f"unsupported SHAP value shape: {values.shape}")


def _fallback_contributions(
    classifier: Any,
    transformed_values: np.ndarray,
) -> np.ndarray:
    if isinstance(classifier, LogisticRegression):
        positive_index = _positive_class_index(classifier)
        coefficients = classifier.coef_[0 if classifier.coef_.shape[0] == 1 else positive_index]
        return transformed_values * coefficients

    if isinstance(classifier, RandomForestClassifier):
        full_probability = classifier.predict_proba(transformed_values.reshape(1, -1))[
            0, _positive_class_index(classifier)
        ]
        importances = np.asarray(classifier.feature_importances_)
        contributions = np.zeros_like(transformed_values, dtype=float)
        for index in np.flatnonzero(np.abs(transformed_values) > 1e-12):
            masked = transformed_values.copy()
            masked[index] = 0.0
            masked_probability = classifier.predict_proba(masked.reshape(1, -1))[
                0, _positive_class_index(classifier)
            ]
            direction = 1.0 if full_probability >= masked_probability else -1.0
            contributions[index] = (
                direction * importances[index] * abs(transformed_values[index])
            )
        return contributions

    raise TypeError(f"unsupported classifier for explanation: {type(classifier).__name__}")


def explain_prediction(input_data: Mapping[str, Any]) -> dict[str, Any]:
    """Explain the positive-class probability without changing model prediction logic."""
    try:
        model, source_features = _load_artifacts()
        frame = pd.DataFrame([dict(input_data)], columns=source_features)
        preprocessor = model.named_steps["preprocessor"]
        classifier = model.named_steps["classifier"]
        transformed = preprocessor.transform(frame)
        transformed_values = np.asarray(
            transformed.toarray() if hasattr(transformed, "toarray") else transformed
        )[0]
        transformed_names = np.asarray(preprocessor.get_feature_names_out())

        try:
            contributions = _shap_contributions(classifier, transformed_values)
            method = "SHAP"
        except Exception:
            contributions = _fallback_contributions(classifier, transformed_values)
            method = "model_contribution_fallback"

        factors = _format_factors(
            transformed_names,
            transformed_values,
            np.asarray(contributions),
            source_features,
        )
        return {"method": method, "top_factors": factors}
    except Exception:
        return {"method": "model_contribution_fallback", "top_factors": []}
