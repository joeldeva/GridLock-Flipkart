"""Clean AstraFlow events and create model-ready, non-leaky features."""

from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable
from zoneinfo import ZoneInfo

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET = PROJECT_ROOT / "data" / "Astram_event_data.csv"
DEFAULT_OUTPUT = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"
DEFAULT_REPORT = PROJECT_ROOT / "backend" / "reports" / "cleaning_feature_report.md"

REQUIRED_COLUMNS = {
    "start_datetime",
    "event_type",
    "event_cause",
    "corridor",
    "police_station",
    "priority",
    "address",
    "requires_road_closure",
}

LEAKAGE_COLUMNS = [
    "status",
    "closed_datetime",
    "resolved_datetime",
    "resolved_at_latitude",
    "resolved_at_longitude",
    "closed_by_id",
    "resolved_by_id",
    "modified_datetime",
]

SPARSE_COLUMNS = [
    "map_file",
    "comment",
    "meta_data",
    "direction",
    "route_path",
    "assigned_to_police_id",
    "citizen_accident_id",
]

CAUSE_RISK_POINTS = {
    "accident": 30,
    "fire": 30,
    "congestion": 25,
    "water_logging": 25,
    "tree_fall": 25,
    "construction": 15,
    "pot_holes": 15,
    "road_conditions": 15,
    "vehicle_breakdown": 15,
    "public_event": 10,
    "others": 5,
}

PRIORITY_RISK_POINTS = {"High": 25, "Medium": 15, "Low": 5}

MODEL_SAFE_FEATURES = [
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

IST = ZoneInfo("Asia/Kolkata")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Clean AstraFlow events and generate engineered features."
    )
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    return parser.parse_args()


def snake_case(value: object) -> object:
    if pd.isna(value):
        return pd.NA
    cleaned = re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower()).strip("_")
    return cleaned or pd.NA


def clean_display_text(series: pd.Series, default: str | None = None) -> pd.Series:
    cleaned = series.astype("string").str.strip().str.replace(r"\s+", " ", regex=True)
    cleaned = cleaned.mask(cleaned.eq(""))
    return cleaned.fillna(default) if default is not None else cleaned


def clean_categories(dataframe: pd.DataFrame) -> None:
    for column in ("event_type", "event_cause"):
        dataframe[column] = dataframe[column].map(snake_case).astype("string")

    dataframe["corridor"] = clean_display_text(dataframe["corridor"], "Unknown")
    dataframe["police_station"] = clean_display_text(dataframe["police_station"])
    dataframe["priority"] = (
        clean_display_text(dataframe["priority"], "Unknown")
        .str.lower()
        .map({"high": "High", "medium": "Medium", "low": "Low", "unknown": "Unknown"})
        .fillna("Unknown")
        .astype("string")
    )


def parse_event_datetime_ist(value: object) -> pd.Timestamp:
    """Convert aware timestamps to IST and localize naive timestamps as IST."""
    if pd.isna(value):
        return pd.NaT
    try:
        parsed = pd.Timestamp(value)
    except (TypeError, ValueError):
        return pd.NaT

    if parsed.tzinfo is None:
        return parsed.tz_localize(IST)
    return parsed.tz_convert(IST)


def add_time_features(dataframe: pd.DataFrame) -> int:
    parsed_values = dataframe["start_datetime"].map(parse_event_datetime_ist)
    event_datetime_ist = pd.to_datetime(parsed_values, errors="coerce", utc=True).dt.tz_convert(
        IST
    )
    invalid_count = int(event_datetime_ist.isna().sum())
    dataframe["start_datetime"] = event_datetime_ist
    dataframe["event_datetime_ist"] = event_datetime_ist
    dataframe["event_hour_ist"] = event_datetime_ist.dt.hour.astype("Int64")
    dataframe["event_day_of_week_ist"] = event_datetime_ist.dt.day_name().astype("string")
    dataframe["event_month_ist"] = event_datetime_ist.dt.month.astype("Int64")

    valid = event_datetime_ist.notna()
    dataframe["is_weekend_ist"] = (
        (event_datetime_ist.dt.dayofweek >= 5).astype("boolean").mask(~valid)
    )
    peak_hour = dataframe["event_hour_ist"].between(7, 11) | dataframe[
        "event_hour_ist"
    ].between(17, 21)
    dataframe["is_peak_hour_ist"] = peak_hour.astype("boolean").mask(~valid)
    return invalid_count


def normalize_target(series: pd.Series) -> pd.Series:
    if pd.api.types.is_bool_dtype(series):
        return series.astype("boolean")

    normalized = series.astype("string").str.strip().str.lower()
    mapped = normalized.map(
        {"true": True, "1": True, "yes": True, "false": False, "0": False, "no": False}
    )
    invalid = mapped.isna() & normalized.notna()
    if invalid.any():
        unexpected = ", ".join(sorted(normalized[invalid].dropna().unique()))
        raise ValueError(f"unexpected requires_road_closure values: {unexpected}")
    return mapped.astype("boolean")


def add_risk_features(dataframe: pd.DataFrame) -> None:
    score = pd.Series(0, index=dataframe.index, dtype="int64")
    score += dataframe["event_type"].eq("unplanned").astype("int64") * 10
    score += dataframe["event_cause"].map(CAUSE_RISK_POINTS).fillna(0).astype("int64")
    score += dataframe["priority"].map(PRIORITY_RISK_POINTS).fillna(0).astype("int64")

    normalized_corridor = dataframe["corridor"].str.strip().str.casefold()
    known_corridor = ~normalized_corridor.isin({"unknown", "non-corridor"})
    score += known_corridor.astype("int64") * 10
    score += dataframe["is_peak_hour_ist"].fillna(False).astype("int64") * 15

    dataframe["risk_score"] = score.clip(0, 100)
    dataframe["severity_label"] = pd.cut(
        dataframe["risk_score"],
        bins=[-1, 35, 65, 100],
        labels=["Low", "Medium", "High"],
    ).astype("string")


def distribution_table(series: pd.Series) -> str:
    values = series.astype("string").fillna("<MISSING>")
    counts = values.value_counts(dropna=False)
    rows = ["| Value | Count | Percent |", "| --- | ---: | ---: |"]
    rows.extend(
        f"| {value} | {count:,} | {(count / len(series) * 100):.2f}% |"
        for value, count in counts.items()
    )
    return "\n".join(rows)


def bullet_columns(columns: Iterable[str]) -> list[str]:
    return [f"- `{column}`" for column in columns]


def build_report(
    dataframe: pd.DataFrame,
    dataset_path: Path,
    output_path: Path,
    dropped_columns: list[str],
    invalid_timestamps: int,
) -> str:
    sections = [
        "# AstraFlow Cleaning and Feature Report",
        "",
        f"- Generated: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"- Input: `{dataset_path}`",
        f"- Output: `{output_path}`",
        f"- Final rows: **{len(dataframe):,}**",
        f"- Final columns: **{len(dataframe.columns):,}**",
        f"- Invalid or missing start timestamps: **{invalid_timestamps:,}**",
        "",
        "## Columns Kept",
        "",
        *bullet_columns(dataframe.columns),
        "",
        "## Columns Dropped",
        "",
        *bullet_columns(dropped_columns),
        "",
        "## Model-Safe Feature List",
        "",
        *bullet_columns(MODEL_SAFE_FEATURES),
        "",
        "The target is `requires_road_closure`; it is not an input feature. `risk_score` and `severity_label` are operational heuristic outputs and are not included in this model-safe input list.",
        "",
        "## Analysis-Only Columns",
        "",
        "- `end_datetime` is retained for retrospective duration and operational analysis only. It must not be used for model training because it is not known when an event begins.",
        "",
        "## Target Distribution",
        "",
        distribution_table(dataframe["requires_road_closure"]),
        "",
        "## Severity Distribution",
        "",
        distribution_table(dataframe["severity_label"]),
        "",
        "## Feature Engineering",
        "",
        "- A timezone-aware `start_datetime` is converted to `Asia/Kolkata`; a timezone-naive value is assumed to already represent `Asia/Kolkata` time.",
        "- `event_datetime_ist` stores the localized event timestamp.",
        "- Peak hours are 07:00-11:59 and 17:00-21:59 IST.",
        "- Weekend events are Saturday or Sunday.",
        "- `risk_score` is a target-independent additive heuristic from 0 to 100: unplanned event (10), event cause (0-30), priority (0-25), known corridor (10), and peak hour (15).",
        "- `severity_label` maps 0-35 to Low, 36-65 to Medium, and 66-100 to High.",
        "",
        "## Leakage Prevention",
        "",
        "The exported data excludes status, closure/resolution timestamps and coordinates, resolver identifiers, and modified time. These fields are generated or updated after an event progresses and could reveal the outcome to a model. `end_datetime` remains in the CSV only for analysis and is explicitly excluded from the model-safe feature list. The rule-based risk score does not use `requires_road_closure`, `end_datetime`, or any dropped post-event field.",
    ]
    return "\n".join(sections).rstrip() + "\n"


def main() -> int:
    args = parse_args()
    dataset_path = args.dataset.expanduser().resolve()
    output_path = args.output.expanduser().resolve()
    report_path = args.report.expanduser().resolve()

    if not dataset_path.is_file():
        print(f"Error: dataset not found at '{dataset_path}'.", file=sys.stderr)
        return 1

    try:
        dataframe = pd.read_csv(dataset_path, low_memory=False)
        missing_columns = sorted(REQUIRED_COLUMNS.difference(dataframe.columns))
        if missing_columns:
            raise ValueError(f"missing required columns: {', '.join(missing_columns)}")

        invalid_timestamps = add_time_features(dataframe)
        clean_categories(dataframe)
        dataframe["address"] = clean_display_text(dataframe["address"], "Unknown")
        dataframe["requires_road_closure"] = normalize_target(
            dataframe["requires_road_closure"]
        )
        add_risk_features(dataframe)

        requested_drops = LEAKAGE_COLUMNS + SPARSE_COLUMNS
        dropped_columns = [column for column in requested_drops if column in dataframe.columns]
        dataframe = dataframe.drop(columns=dropped_columns)

        output_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        dataframe.to_csv(
            output_path,
            index=False,
            date_format="%Y-%m-%dT%H:%M:%S.%f%z",
        )
        report_path.write_text(
            build_report(
                dataframe,
                dataset_path,
                output_path,
                dropped_columns,
                invalid_timestamps,
            ),
            encoding="utf-8",
        )
    except (OSError, UnicodeError, pd.errors.ParserError, ValueError) as error:
        print(f"Error: cleaning failed: {error}", file=sys.stderr)
        return 1

    print(f"Clean dataset saved to: {output_path}")
    print(f"Report saved to: {report_path}")
    print(f"Final shape: {len(dataframe):,} rows x {len(dataframe.columns):,} columns")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
