# AstraFlow Cleaning and Feature Report

- Generated: 2026-06-19T18:19:42+00:00
- Input: `C:\Users\devaj\OneDrive\Documents\Flipkart Gridlock\data\Astram_event_data.csv`
- Output: `C:\Users\devaj\OneDrive\Documents\Flipkart Gridlock\backend\models\clean_events.csv`
- Final rows: **8,173**
- Final columns: **39**
- Invalid or missing start timestamps: **0**

## Columns Kept

- `id`
- `event_type`
- `latitude`
- `longitude`
- `endlatitude`
- `endlongitude`
- `address`
- `end_address`
- `event_cause`
- `requires_road_closure`
- `start_datetime`
- `end_datetime`
- `authenticated`
- `description`
- `veh_type`
- `veh_no`
- `corridor`
- `priority`
- `cargo_material`
- `reason_breakdown`
- `age_of_truck`
- `created_date`
- `client_id`
- `created_by_id`
- `last_modified_by_id`
- `police_station`
- `kgid`
- `resolved_at_address`
- `gba_identifier`
- `zone`
- `junction`
- `event_datetime_ist`
- `event_hour_ist`
- `event_day_of_week_ist`
- `event_month_ist`
- `is_weekend_ist`
- `is_peak_hour_ist`
- `risk_score`
- `severity_label`

## Columns Dropped

- `status`
- `closed_datetime`
- `resolved_datetime`
- `resolved_at_latitude`
- `resolved_at_longitude`
- `closed_by_id`
- `resolved_by_id`
- `modified_datetime`
- `map_file`
- `comment`
- `meta_data`
- `direction`
- `route_path`
- `assigned_to_police_id`
- `citizen_accident_id`

## Model-Safe Feature List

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

The target is `requires_road_closure`; it is not an input feature. `risk_score` and `severity_label` are operational heuristic outputs and are not included in this model-safe input list.

## Analysis-Only Columns

- `end_datetime` is retained for retrospective duration and operational analysis only. It must not be used for model training because it is not known when an event begins.

## Target Distribution

| Value | Count | Percent |
| --- | ---: | ---: |
| False | 7,497 | 91.73% |
| True | 676 | 8.27% |

## Severity Distribution

| Value | Count | Percent |
| --- | ---: | ---: |
| Medium | 4,391 | 53.73% |
| High | 1,898 | 23.22% |
| Low | 1,884 | 23.05% |

## Feature Engineering

- A timezone-aware `start_datetime` is converted to `Asia/Kolkata`; a timezone-naive value is assumed to already represent `Asia/Kolkata` time.
- `event_datetime_ist` stores the localized event timestamp.
- Peak hours are 07:00-11:59 and 17:00-21:59 IST.
- Weekend events are Saturday or Sunday.
- `risk_score` is a target-independent additive heuristic from 0 to 100: unplanned event (10), event cause (0-30), priority (0-25), known corridor (10), and peak hour (15).
- `severity_label` maps 0-35 to Low, 36-65 to Medium, and 66-100 to High.

## Leakage Prevention

The exported data excludes status, closure/resolution timestamps and coordinates, resolver identifiers, and modified time. These fields are generated or updated after an event progresses and could reveal the outcome to a model. `end_datetime` remains in the CSV only for analysis and is explicitly excluded from the model-safe feature list. The rule-based risk score does not use `requires_road_closure`, `end_datetime`, or any dropped post-event field.
