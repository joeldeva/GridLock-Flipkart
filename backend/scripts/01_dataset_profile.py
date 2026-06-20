"""Profile the AstraFlow event dataset and write a Markdown report."""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET = PROJECT_ROOT / "data" / "Astram_event_data.csv"
DEFAULT_REPORT = PROJECT_ROOT / "backend" / "reports" / "dataset_profile.md"

FIELD_ALIASES = {
    "Event type": ("event_type", "event type"),
    "Event cause": ("event_cause", "event cause", "cause"),
    "Corridor": ("corridor",),
    "Police station": ("police_station", "police station"),
    "Priority": ("priority",),
    "Status": ("status",),
    "Road closure": (
        "requires_road_closure",
        "road_closure",
        "road closure",
        "is_road_closed",
    ),
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Inspect the AstraFlow CSV and generate a Markdown profile."
    )
    parser.add_argument(
        "--dataset",
        type=Path,
        default=DEFAULT_DATASET,
        help=f"CSV path (default: {DEFAULT_DATASET})",
    )
    parser.add_argument(
        "--report",
        type=Path,
        default=DEFAULT_REPORT,
        help=f"Output report path (default: {DEFAULT_REPORT})",
    )
    parser.add_argument(
        "--top-n",
        type=int,
        default=10,
        help="Number of frequent values to show (default: 10)",
    )
    return parser.parse_args()


def normalized_name(value: str) -> str:
    return " ".join(value.strip().lower().replace("_", " ").split())


def find_column(columns: Iterable[str], aliases: Iterable[str]) -> str | None:
    lookup = {normalized_name(column): column for column in columns}
    for alias in aliases:
        match = lookup.get(normalized_name(alias))
        if match:
            return match
    return None


def identify_timestamp_columns(dataframe: pd.DataFrame) -> list[str]:
    markers = ("date", "time", "datetime", "timestamp")
    matches = []
    for column in dataframe.columns:
        normalized = normalized_name(column)
        is_named_timestamp = any(marker in normalized.split() for marker in markers)
        is_at_timestamp = normalized.endswith(" at")
        is_datetime_dtype = pd.api.types.is_datetime64_any_dtype(dataframe[column])
        if is_named_timestamp or is_at_timestamp or is_datetime_dtype:
            matches.append(column)
    return matches


def identify_coordinate_columns(columns: Iterable[str]) -> tuple[list[str], list[str]]:
    latitude = [column for column in columns if "latitude" in normalized_name(column)]
    longitude = [column for column in columns if "longitude" in normalized_name(column)]
    return latitude, longitude


def markdown_table(headers: list[str], rows: Iterable[Iterable[object]]) -> str:
    def clean(value: object) -> str:
        return str(value).replace("|", "\\|").replace("\n", " ")

    lines = [
        "| " + " | ".join(map(clean, headers)) + " |",
        "| " + " | ".join("---" for _ in headers) + " |",
    ]
    lines.extend("| " + " | ".join(clean(value) for value in row) + " |" for row in rows)
    return "\n".join(lines)


def top_values(series: pd.Series, top_n: int) -> pd.DataFrame:
    display = series.astype("string").fillna("<MISSING>")
    counts = display.value_counts(dropna=False).head(top_n)
    percentages = counts.div(len(series)).mul(100)
    return pd.DataFrame({"Value": counts.index, "Count": counts.values, "Percent": percentages.values})


def build_report(dataframe: pd.DataFrame, dataset_path: Path, top_n: int) -> str:
    missing = dataframe.isna().mean().mul(100)
    timestamp_columns = identify_timestamp_columns(dataframe)
    latitude_columns, longitude_columns = identify_coordinate_columns(dataframe.columns)

    sections = [
        "# AstraFlow Dataset Profile",
        "",
        f"- Generated: {datetime.now(timezone.utc).isoformat(timespec='seconds')}",
        f"- Dataset: `{dataset_path}`",
        f"- Rows: **{len(dataframe):,}**",
        f"- Columns: **{len(dataframe.columns):,}**",
        "",
        "## Columns and Data Types",
        "",
        markdown_table(
            ["Column", "Data type", "Missing values", "Missing percent"],
            (
                (column, dataframe[column].dtype, int(dataframe[column].isna().sum()), f"{missing[column]:.2f}%")
                for column in dataframe.columns
            ),
        ),
        "",
        "## Detected Timestamp Columns",
        "",
        *(f"- `{column}`" for column in timestamp_columns),
        "" if timestamp_columns else "No timestamp columns detected.",
        "",
        "## Detected Coordinate Columns",
        "",
        f"- Latitude: {', '.join(f'`{column}`' for column in latitude_columns) or 'None detected'}",
        f"- Longitude: {', '.join(f'`{column}`' for column in longitude_columns) or 'None detected'}",
        "",
        "## Frequent Values",
    ]

    for label, aliases in FIELD_ALIASES.items():
        column = find_column(dataframe.columns, aliases)
        if column is None:
            continue
        values = top_values(dataframe[column], top_n)
        sections.extend(
            [
                "",
                f"### {label} (`{column}`)",
                "",
                markdown_table(
                    ["Value", "Count", "Percent"],
                    ((row.Value, row.Count, f"{row.Percent:.2f}%") for row in values.itertuples(index=False)),
                ),
            ]
        )

    return "\n".join(sections).rstrip() + "\n"


def print_summary(dataframe: pd.DataFrame, top_n: int) -> None:
    timestamps = identify_timestamp_columns(dataframe)
    latitudes, longitudes = identify_coordinate_columns(dataframe.columns)

    print(f"Rows: {len(dataframe):,}")
    print(f"Columns: {len(dataframe.columns):,}")
    print("\nColumn names:")
    print("\n".join(f"- {column}" for column in dataframe.columns))
    print("\nMissing value percentage per column:")
    print(dataframe.isna().mean().mul(100).round(2).to_string())
    print("\nData types:")
    print(dataframe.dtypes.to_string())
    print(f"\nTimestamp columns: {', '.join(timestamps) or 'None detected'}")
    print(f"Latitude columns: {', '.join(latitudes) or 'None detected'}")
    print(f"Longitude columns: {', '.join(longitudes) or 'None detected'}")

    for label, aliases in FIELD_ALIASES.items():
        column = find_column(dataframe.columns, aliases)
        if column:
            print(f"\nTop {top_n} values for {label} ({column}):")
            print(top_values(dataframe[column], top_n).to_string(index=False))


def main() -> int:
    args = parse_args()
    dataset_path = args.dataset.expanduser().resolve()
    report_path = args.report.expanduser().resolve()

    if not dataset_path.is_file():
        print(
            f"Error: dataset not found at '{dataset_path}'.\n"
            "Provide the correct file with --dataset PATH.",
            file=sys.stderr,
        )
        return 1
    if args.top_n < 1:
        print("Error: --top-n must be at least 1.", file=sys.stderr)
        return 2

    try:
        dataframe = pd.read_csv(dataset_path, low_memory=False)
    except (OSError, UnicodeError, pd.errors.ParserError) as error:
        print(f"Error: unable to read '{dataset_path}': {error}", file=sys.stderr)
        return 1

    print_summary(dataframe, args.top_n)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(
        build_report(dataframe, dataset_path, args.top_n), encoding="utf-8"
    )
    print(f"\nReport saved to: {report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
