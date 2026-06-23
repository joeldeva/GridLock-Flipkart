const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });
  } catch (error) {
    throw new ApiError('Unable to reach the AstraFlow backend. Confirm FastAPI is running on port 8000.');
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg).join(', ')
      : detail || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload;
}

export function getSummary() {
  return request('/summary');
}

export function getEvents({ limit = 500, offset = 0, severity = '', eventType = '', validCoordinatesOnly = true, includeDemoEvents = true } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    valid_coordinates_only: String(validCoordinatesOnly),
    include_demo_events: String(includeDemoEvents),
  });
  if (severity) params.set('severity', severity);
  if (eventType) params.set('event_type', eventType);
  return request(`/events?${params.toString()}`);
}

export function getHotspots() {
  return request('/hotspots');
}

export function getKpis() {
  return request('/kpis');
}

export function getMonitoringSummary() {
  return request('/monitoring/summary');
}

export function getKnowledgeGraphSummary() {
  return request('/knowledge-graph/summary');
}

export function getEventMemory(eventCause = '', corridor = '') {
  const params = new URLSearchParams();
  if (eventCause) params.set('event_cause', eventCause);
  if (corridor) params.set('corridor', corridor);
  const query = params.toString();
  return request(`/knowledge-graph/event-memory${query ? `?${query}` : ''}`);
}

export function submitPostEventFeedback(payload) {
  return request('/feedback/post-event', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getFeedbackSummary() {
  return request('/feedback/summary');
}

export function simulateDigitalTwin(payload) {
  return request('/digital-twin/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runAgentDecision(payload) {
  return request('/agents/decision', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function predictEvent(event) {
  return request('/predict', {
    method: 'POST',
    body: JSON.stringify(event),
  });
}

export function createDemoEvent(event) {
  return request('/events/demo-create', {
    method: 'POST',
    body: JSON.stringify(event),
  });
}

export function compareScenarios(scenarioA, scenarioB) {
  return request('/scenario/compare', {
    method: 'POST',
    body: JSON.stringify({ scenario_a: scenarioA, scenario_b: scenarioB }),
  });
}

export { API_BASE_URL };
