# AstraFlow Dataset Profile

- Generated: 2026-06-19T18:12:51+00:00
- Dataset: `C:\Users\devaj\OneDrive\Documents\Flipkart Gridlock\data\Astram_event_data.csv`
- Rows: **8,173**
- Columns: **46**

## Columns and Data Types

| Column | Data type | Missing values | Missing percent |
| --- | --- | --- | --- |
| id | object | 0 | 0.00% |
| event_type | object | 0 | 0.00% |
| latitude | float64 | 0 | 0.00% |
| longitude | float64 | 0 | 0.00% |
| endlatitude | float64 | 169 | 2.07% |
| endlongitude | float64 | 169 | 2.07% |
| address | object | 3 | 0.04% |
| end_address | object | 7486 | 91.59% |
| event_cause | object | 0 | 0.00% |
| requires_road_closure | bool | 0 | 0.00% |
| start_datetime | object | 0 | 0.00% |
| end_datetime | object | 7683 | 94.00% |
| status | object | 0 | 0.00% |
| authenticated | object | 0 | 0.00% |
| modified_datetime | object | 0 | 0.00% |
| map_file | float64 | 8173 | 100.00% |
| direction | object | 8130 | 99.47% |
| description | object | 1360 | 16.64% |
| veh_type | object | 3286 | 40.21% |
| veh_no | object | 3287 | 40.22% |
| corridor | object | 20 | 0.24% |
| priority | object | 2 | 0.02% |
| cargo_material | object | 7897 | 96.62% |
| reason_breakdown | object | 7897 | 96.62% |
| age_of_truck | float64 | 7897 | 96.62% |
| created_date | object | 0 | 0.00% |
| route_path | object | 8036 | 98.32% |
| client_id | int64 | 0 | 0.00% |
| created_by_id | object | 2 | 0.02% |
| last_modified_by_id | object | 3 | 0.04% |
| assigned_to_police_id | object | 8045 | 98.43% |
| citizen_accident_id | object | 8045 | 98.43% |
| comment | float64 | 8173 | 100.00% |
| police_station | object | 0 | 0.00% |
| meta_data | float64 | 8173 | 100.00% |
| kgid | object | 259 | 3.17% |
| resolved_at_address | object | 8099 | 99.09% |
| resolved_at_latitude | float64 | 8099 | 99.09% |
| resolved_at_longitude | float64 | 8099 | 99.09% |
| closed_by_id | object | 5032 | 61.57% |
| closed_datetime | object | 5032 | 61.57% |
| resolved_by_id | object | 8099 | 99.09% |
| resolved_datetime | object | 8099 | 99.09% |
| gba_identifier | object | 4729 | 57.86% |
| zone | object | 4729 | 57.86% |
| junction | object | 5663 | 69.29% |

## Detected Timestamp Columns

- `start_datetime`
- `end_datetime`
- `modified_datetime`
- `created_date`
- `closed_datetime`
- `resolved_datetime`


## Detected Coordinate Columns

- Latitude: `latitude`, `endlatitude`, `resolved_at_latitude`
- Longitude: `longitude`, `endlongitude`, `resolved_at_longitude`

## Frequent Values

### Event type (`event_type`)

| Value | Count | Percent |
| --- | --- | --- |
| unplanned | 7706 | 94.29% |
| planned | 467 | 5.71% |

### Event cause (`event_cause`)

| Value | Count | Percent |
| --- | --- | --- |
| vehicle_breakdown | 4896 | 59.90% |
| others | 638 | 7.81% |
| pot_holes | 537 | 6.57% |
| construction | 480 | 5.87% |
| water_logging | 458 | 5.60% |
| accident | 365 | 4.47% |
| tree_fall | 284 | 3.47% |
| road_conditions | 170 | 2.08% |
| congestion | 136 | 1.66% |
| public_event | 84 | 1.03% |

### Corridor (`corridor`)

| Value | Count | Percent |
| --- | --- | --- |
| Non-corridor | 3124 | 38.22% |
| Mysore Road | 743 | 9.09% |
| Bellary Road 1 | 610 | 7.46% |
| Tumkur Road | 458 | 5.60% |
| Bellary Road 2 | 379 | 4.64% |
| Hosur Road | 298 | 3.65% |
| ORR North 1 | 275 | 3.36% |
| Old Madras Road | 263 | 3.22% |
| Magadi Road | 245 | 3.00% |
| ORR East 1 | 244 | 2.99% |

### Police station (`police_station`)

| Value | Count | Percent |
| --- | --- | --- |
| Yelahanka | 377 | 4.61% |
| HAL Old Airport | 361 | 4.42% |
| Sadashivanagar | 302 | 3.70% |
| Byatarayanapura | 297 | 3.63% |
| Halasuru Gate | 297 | 3.63% |
| Yeshwanthpura | 280 | 3.43% |
| Hennuru | 276 | 3.38% |
| Kodigehalli | 272 | 3.33% |
| Banaswadi | 245 | 3.00% |
| K.R. Pura | 228 | 2.79% |

### Priority (`priority`)

| Value | Count | Percent |
| --- | --- | --- |
| High | 5030 | 61.54% |
| Low | 3141 | 38.43% |
| <MISSING> | 2 | 0.02% |

### Status (`status`)

| Value | Count | Percent |
| --- | --- | --- |
| closed | 7095 | 86.81% |
| active | 1007 | 12.32% |
| resolved | 71 | 0.87% |

### Road closure (`requires_road_closure`)

| Value | Count | Percent |
| --- | --- | --- |
| False | 7497 | 91.73% |
| True | 676 | 8.27% |
