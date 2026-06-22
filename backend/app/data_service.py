"""Read-only access to cleaned AstraFlow event data."""

from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any

import pandas as pd

from backend.app.cloud_storage import firestore_client, uses_firestore


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_PATH = PROJECT_ROOT / "backend" / "models" / "clean_events.csv"
DEFAULT_DEMO_EVENTS_PATH = PROJECT_ROOT / "backend" / "reports" / "demo_events.jsonl"

EVENT_COLUMNS = [
    "id",
    "event_type",
    "event_cause",
    "latitude",
    "longitude",
    "corridor",
    "police_station",
    "priority",
    "requires_road_closure",
    "risk_score",
    "severity_label",
    "start_datetime",
]


class DataServiceError(RuntimeError):
    """Raised when cleaned event data cannot be loaded or validated."""


def _normalize_boolean(series: pd.Series, column: str) -> pd.Series:
    if pd.api.types.is_bool_dtype(series):
        normalized = series.astype("boolean")
    else:
        normalized = (
            series.astype("string")
            .str.strip()
            .str.lower()
            .map(
                {
                    "true": True,
                    "1": True,
                    "yes": True,
                    "false": False,
                    "0": False,
                    "no": False,
                }
            )
            .astype("boolean")
        )
    if normalized.isna().any():
        raise DataServiceError(f"{column} contains missing or invalid boolean values")
    return normalized.astype(bool)


class EventDataService:
    """Cache validated event data in memory for summary and map queries."""

    def __init__(
        self,
        dataset_path: str | Path = DEFAULT_DATASET_PATH,
        demo_events_path: str | Path = DEFAULT_DEMO_EVENTS_PATH,
    ) -> None:
        self.dataset_path = Path(dataset_path).expanduser().resolve()
        self.demo_events_path = Path(demo_events_path).expanduser().resolve()
        self._demo_lock = Lock()
        self._dataframe = self._load_data()

    def _load_data(self) -> pd.DataFrame:
        if not self.dataset_path.is_file():
            raise DataServiceError(f"dataset not found at '{self.dataset_path}'")
        try:
            dataframe = pd.read_csv(self.dataset_path, low_memory=False)
        except (OSError, UnicodeError, pd.errors.ParserError) as error:
            raise DataServiceError(f"unable to read cleaned dataset: {error}") from error

        missing = sorted(set(EVENT_COLUMNS).difference(dataframe.columns))
        if missing:
            raise DataServiceError(
                f"cleaned dataset is missing columns: {', '.join(missing)}"
            )

        dataframe = dataframe.loc[:, EVENT_COLUMNS].copy()
        dataframe["requires_road_closure"] = _normalize_boolean(
            dataframe["requires_road_closure"], "requires_road_closure"
        )
        dataframe["risk_score"] = pd.to_numeric(
            dataframe["risk_score"], errors="coerce"
        )
        if dataframe["risk_score"].isna().any() or not dataframe[
            "risk_score"
        ].between(0, 100).all():
            raise DataServiceError("risk_score must contain values from 0 to 100")
        dataframe["risk_score"] = dataframe["risk_score"].astype(int)

        valid_severities = {"Low", "Medium", "High"}
        if not set(dataframe["severity_label"].dropna().unique()).issubset(
            valid_severities
        ) or dataframe["severity_label"].isna().any():
            raise DataServiceError("severity_label contains invalid values")

        parsed_datetimes = pd.to_datetime(
            dataframe["start_datetime"], format="mixed", errors="coerce", utc=True
        )
        if parsed_datetimes.isna().any():
            raise DataServiceError("start_datetime contains invalid values")
        dataframe["start_datetime"] = parsed_datetimes.dt.tz_convert("Asia/Kolkata")

        for column in (
            "id",
            "event_type",
            "event_cause",
            "corridor",
            "police_station",
            "priority",
        ):
            dataframe[column] = dataframe[column].astype("string").fillna("Unknown")

        for column in ("latitude", "longitude"):
            dataframe[column] = pd.to_numeric(dataframe[column], errors="coerce")
        return dataframe

    @property
    def total_events(self) -> int:
        return len(self._dataframe)

    def summary(self) -> dict[str, int]:
        event_types = self._dataframe["event_type"].str.casefold()
        severities = self._dataframe["severity_label"]
        return {
            "total_events": self.total_events,
            "planned_events": int(event_types.eq("planned").sum()),
            "unplanned_events": int(event_types.eq("unplanned").sum()),
            "road_closure_events": int(
                self._dataframe["requires_road_closure"].sum()
            ),
            "high_severity_events": int(severities.eq("High").sum()),
            "medium_severity_events": int(severities.eq("Medium").sum()),
            "low_severity_events": int(severities.eq("Low").sum()),
        }

    def events(
        self,
        limit: int,
        offset: int = 0,
        severity: str | None = None,
        event_type: str | None = None,
        valid_coordinates_only: bool = False,
        include_demo_events: bool = True,
    ) -> dict[str, Any]:
        filtered = self._dataframe
        if severity:
            filtered = filtered[
                filtered["severity_label"].str.casefold() == severity.casefold()
            ]
        if event_type:
            filtered = filtered[
                filtered["event_type"].str.casefold() == event_type.casefold()
            ]

        valid_coordinates = self._valid_coordinate_mask(filtered)
        if valid_coordinates_only:
            filtered = filtered[valid_coordinates]

        historical_records = self._records(filtered)
        demo_records = self.demo_events() if include_demo_events else []
        demo_records = [
            event
            for event in demo_records
            if self._demo_matches(
                event,
                severity=severity,
                event_type=event_type,
                valid_coordinates_only=valid_coordinates_only,
            )
        ]
        combined = [*demo_records, *historical_records]
        page = combined[offset : offset + limit]
        valid_coordinate_count = sum(
            self._coordinates_are_valid(event.get("latitude"), event.get("longitude"))
            for event in combined
        )
        return {
            "total_available": self.total_events,
            "returned_count": len(page),
            "limit": limit,
            "offset": offset,
            "valid_coordinate_count": valid_coordinate_count,
            "demo_event_count": len(demo_records),
            "filters_applied": {
                "severity": severity,
                "event_type": event_type,
                "valid_coordinates_only": valid_coordinates_only,
                "include_demo_events": include_demo_events,
            },
            "events": page,
        }

    @staticmethod
    def _coordinates_are_valid(latitude: Any, longitude: Any) -> bool:
        try:
            return -90 <= float(latitude) <= 90 and -180 <= float(longitude) <= 180
        except (TypeError, ValueError):
            return False

    def _demo_matches(
        self,
        event: dict[str, Any],
        severity: str | None,
        event_type: str | None,
        valid_coordinates_only: bool,
    ) -> bool:
        if severity and str(event.get("severity_label", "")).casefold() != severity.casefold():
            return False
        if event_type and str(event.get("event_type", "")).casefold() != event_type.casefold():
            return False
        return not valid_coordinates_only or self._coordinates_are_valid(
            event.get("latitude"), event.get("longitude")
        )

    @staticmethod
    def _valid_coordinate_mask(dataframe: pd.DataFrame) -> pd.Series:
        return (
            dataframe["latitude"].notna()
            & dataframe["longitude"].notna()
            & dataframe["latitude"].between(-90, 90)
            & dataframe["longitude"].between(-180, 180)
        )

    @staticmethod
    def _record(row: Any) -> dict[str, Any]:
        return {
            "id": str(row.id),
            "event_type": str(row.event_type),
            "event_cause": str(row.event_cause),
            "latitude": None if pd.isna(row.latitude) else float(row.latitude),
            "longitude": None if pd.isna(row.longitude) else float(row.longitude),
            "corridor": str(row.corridor),
            "police_station": str(row.police_station),
            "priority": str(row.priority),
            "source": "historical_dataset",
            "requires_road_closure": bool(row.requires_road_closure),
            "risk_score": int(row.risk_score),
            "severity_label": str(row.severity_label),
            "start_datetime": row.start_datetime.to_pydatetime(),
        }

    def _records(self, dataframe: pd.DataFrame) -> list[dict[str, Any]]:
        return [self._record(row) for row in dataframe.itertuples(index=False)]

    def event_by_id(self, event_id: str) -> dict[str, Any] | None:
        demo_match = next(
            (event for event in self.demo_events() if event.get("id") == event_id),
            None,
        )
        if demo_match is not None:
            return demo_match
        matches = self._dataframe[self._dataframe["id"] == event_id]
        if matches.empty:
            return None
        return self._record(next(matches.itertuples(index=False)))

    def save_demo_event(self, event: dict[str, Any]) -> None:
        if uses_firestore():
            try:
                firestore_client().collection("demo_events").document(event["id"]).set(event)
                return
            except Exception as error:
                raise DataServiceError(f"unable to persist demo event: {error}") from error

        self.demo_events_path.parent.mkdir(parents=True, exist_ok=True)
        serialized = json.dumps(event, ensure_ascii=True, separators=(",", ":"))
        with self._demo_lock, self.demo_events_path.open("a", encoding="utf-8") as file:
            file.write(serialized + "\n")

    def demo_events(self) -> list[dict[str, Any]]:
        if uses_firestore():
            try:
                query = firestore_client().collection("demo_events").order_by(
                    "start_datetime", direction="DESCENDING"
                )
                return [document.to_dict() for document in query.stream()]
            except Exception as error:
                raise DataServiceError(f"unable to read demo events: {error}") from error

        if not self.demo_events_path.is_file():
            return []
        events: list[dict[str, Any]] = []
        line_number = 0
        with self._demo_lock:
            try:
                lines = self.demo_events_path.read_text(encoding="utf-8").splitlines()
                for line_number, line in enumerate(lines, start=1):
                    if not line.strip():
                        continue
                    value = json.loads(line)
                    if not isinstance(value, dict):
                        raise ValueError("JSON value is not an object")
                    events.append(value)
            except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as error:
                raise DataServiceError(
                    f"unable to read demo events near line {line_number}: {error}"
                ) from error
        return list(reversed(events))

    def clear_demo_events(self) -> int:
        if uses_firestore():
            try:
                documents = list(firestore_client().collection("demo_events").stream())
                for document in documents:
                    document.reference.delete()
                return len(documents)
            except Exception as error:
                raise DataServiceError(f"unable to clear demo events: {error}") from error

        count = len(self.demo_events())
        self.demo_events_path.parent.mkdir(parents=True, exist_ok=True)
        with self._demo_lock:
            self.demo_events_path.write_text("", encoding="utf-8")
        return count

    def events_debug(self) -> dict[str, Any]:
        valid_mask = self._valid_coordinate_mask(self._dataframe)
        missing_mask = self._dataframe[["latitude", "longitude"]].isna().any(axis=1)
        invalid_mask = ~valid_mask & ~missing_mask
        valid_events = self._dataframe[valid_mask]
        random_count = min(5, len(valid_events))
        return {
            "total_rows": self.total_events,
            "valid_coordinate_count": int(valid_mask.sum()),
            "missing_coordinate_count": int(missing_mask.sum()),
            "invalid_coordinate_count": int(invalid_mask.sum()),
            "first_5_events_with_coordinates": self._records(valid_events.head(5)),
            "random_5_events_with_coordinates": self._records(
                valid_events.sample(n=random_count, random_state=42)
            ),
            "event_count_by_severity_label": {
                str(name): int(count)
                for name, count in self._dataframe["severity_label"].value_counts().items()
            },
            "event_count_by_event_type": {
                str(name): int(count)
                for name, count in self._dataframe["event_type"].value_counts().items()
            },
        }

    @staticmethod
    def _top_values(series: pd.Series, limit: int = 10) -> list[dict[str, Any]]:
        values = series.astype("string").fillna("Unknown").value_counts().head(limit)
        return [
            {"name": str(name), "event_count": int(count)}
            for name, count in values.items()
        ]

    def hotspots(self) -> dict[str, list[dict[str, Any]]]:
        return {
            "top_corridors": self._top_values(self._dataframe["corridor"]),
            "top_police_stations": self._top_values(
                self._dataframe["police_station"]
            ),
            "top_event_causes": self._top_values(self._dataframe["event_cause"]),
        }
