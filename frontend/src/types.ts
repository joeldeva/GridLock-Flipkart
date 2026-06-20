/** Shared frontend contracts for the AstraFlow API and Stitch UI. */

export type PageId = 'overview' | 'live-map' | 'simulator' | 'hotspot-analytics' | 'response-plan';
export type SeverityLabel = 'Low' | 'Medium' | 'High';
export type PriorityLabel = 'Low' | 'Medium' | 'High' | 'Unknown';

export interface DashboardSummary {
  total_events: number;
  planned_events: number;
  unplanned_events: number;
  road_closure_events: number;
  high_severity_events: number;
  medium_severity_events: number;
  low_severity_events: number;
}

export interface EventRecord {
  id: string;
  event_type: string;
  event_cause: string;
  latitude: number;
  longitude: number;
  corridor: string;
  police_station: string;
  priority: string;
  source: 'historical_dataset' | 'demo_simulator';
  requires_road_closure: boolean | null;
  risk_score: number;
  severity_label: SeverityLabel;
  start_datetime: string;
}

export interface EventsResponse {
  total_available: number;
  returned_count: number;
  limit: number;
  offset: number;
  valid_coordinate_count: number;
  demo_event_count: number;
  filters_applied: {
    severity: SeverityLabel | null;
    event_type: string | null;
    valid_coordinates_only: boolean;
    include_demo_events: boolean;
  };
  events: EventRecord[];
}

export interface HotspotItem {
  name: string;
  event_count: number;
}

export interface HotspotsResponse {
  top_corridors: HotspotItem[];
  top_police_stations: HotspotItem[];
  top_event_causes: HotspotItem[];
}

export interface PredictionRequest {
  event_type: string;
  event_cause: string;
  latitude: number;
  longitude: number;
  corridor: string;
  police_station: string;
  priority: PriorityLabel;
  event_hour_ist: number;
  event_day_of_week_ist: string;
  event_month_ist: number;
  is_weekend_ist: boolean;
  is_peak_hour_ist: boolean;
}

export interface PredictionResult {
  road_closure_probability: number;
  risk_score: number;
  severity_label: SeverityLabel;
  estimated_duration_minutes: number;
  manpower_required: number;
  barricades_required: number;
  diversion_required: boolean;
  action_plan: string[];
  prediction_explanation?: {
    method: 'SHAP' | 'model_contribution_fallback';
    top_factors: Array<{
      feature: string;
      contribution: number;
      direction: 'increases risk' | 'decreases risk';
      human_readable_reason: string;
    }>;
  };
}

export interface DemoEvent extends PredictionRequest, PredictionResult {
  id: string;
  start_datetime: string;
  source: 'demo_simulator';
  requires_road_closure: null;
}

export interface OperationalKpis {
  metric_type: 'operational_proxy';
  disclaimer: string;
  total_incidents: number;
  planned_events: number;
  unplanned_events: number;
  road_closure_rate_percent: number;
  high_severity_count: number;
  medium_severity_count: number;
  low_severity_count: number;
  peak_hour_incidents: number;
  top_corridor_by_volume: string;
  top_police_station_by_volume: string;
  estimated_average_handling_duration_minutes: number;
  high_risk_peak_hour_events: number;
  proxy_secondary_risk_events: number;
  resource_load_estimate: {
    estimated_total_manpower_required: number;
    estimated_total_barricades_required: number;
  };
}

export interface MonitoringSummary {
  total_prediction_requests: number;
  average_latency_ms: number;
  error_count: number;
  last_prediction_time: string | null;
  model_version: 'logistic-regression-chronological-v1.0';
  service_status: string;
  severity_distribution: Record<string, number>;
}

export interface ScenarioCompareResult {
  scenario_a: PredictionResult;
  scenario_b: PredictionResult;
  comparison: {
    risk_score_delta: number;
    closure_probability_delta: number;
    duration_delta_minutes: number;
    manpower_delta: number;
    barricades_delta: number;
    higher_risk_scenario: 'A' | 'B' | 'Equal';
    summary: string;
  };
}

export interface Corridor {
  id: string;
  name: string;
  delay: string;
  status: 'Severely Congested' | 'Degraded' | 'Monitoring' | 'Stable';
  metric: string;
}
