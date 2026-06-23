import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart,
  Bot,
  ChevronRight,
  Clock,
  GitCompare,
  LoaderCircle,
  MapPin,
  Network,
  Play,
  RefreshCcw,
  Save,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrafficCone,
  Truck,
  Users,
} from 'lucide-react';

import { compareScenarios, createDemoEvent, predictEvent, runAgentDecision, simulateDigitalTwin } from '../services/api';
import type { AgentDecisionResult, DemoEvent, DigitalTwinResult, EventRecord, PredictionRequest, PredictionResult, PriorityLabel, ScenarioCompareResult } from '../types';

interface SimulatorProps {
  events: EventRecord[];
  onDemoEventSaved: () => Promise<void> | void;
  onPrediction: (prediction: PredictionResult) => void;
  onExecuteAction: (actionTitle: string) => void;
}

const PRESETS = {
  Accident: {
    event_type: 'unplanned', event_cause: 'accident', latitude: 12.9177, longitude: 77.6238,
    corridor: 'ORR East 1', police_station: 'HSR Layout', priority: 'High', event_hour_ist: 18,
    event_day_of_week_ist: 'Friday', event_month_ist: 6, is_weekend_ist: false, is_peak_hour_ist: true,
  },
  'Vehicle Breakdown': {
    event_type: 'unplanned', event_cause: 'vehicle_breakdown', latitude: 13.0285, longitude: 77.5197,
    corridor: 'Tumkur Road', police_station: 'Peenya', priority: 'High', event_hour_ist: 8,
    event_day_of_week_ist: 'Monday', event_month_ist: 6, is_weekend_ist: false, is_peak_hour_ist: true,
  },
  'Water Logging': {
    event_type: 'unplanned', event_cause: 'water_logging', latitude: 12.9250, longitude: 77.6760,
    corridor: 'ORR East 1', police_station: 'Bellandur', priority: 'High', event_hour_ist: 19,
    event_day_of_week_ist: 'Saturday', event_month_ist: 7, is_weekend_ist: true, is_peak_hour_ist: true,
  },
  'Public Event': {
    event_type: 'planned', event_cause: 'public_event', latitude: 12.9788, longitude: 77.5996,
    corridor: 'Non-corridor', police_station: 'Cubbon Park', priority: 'Medium', event_hour_ist: 17,
    event_day_of_week_ist: 'Sunday', event_month_ist: 6, is_weekend_ist: true, is_peak_hour_ist: true,
  },
  Construction: {
    event_type: 'planned', event_cause: 'construction', latitude: 12.9490, longitude: 77.5440,
    corridor: 'Mysore Road', police_station: 'Byatarayanapura', priority: 'Medium', event_hour_ist: 10,
    event_day_of_week_ist: 'Wednesday', event_month_ist: 6, is_weekend_ist: false, is_peak_hour_ist: true,
  },
} as const satisfies Record<string, PredictionRequest>;

const COMPARE_PRESETS = {
  'Accident at peak hour': PRESETS.Accident,
  'Accident off peak': { ...PRESETS.Accident, event_hour_ist: 14, is_peak_hour_ist: false },
  'Vehicle breakdown': PRESETS['Vehicle Breakdown'],
  'Water logging': PRESETS['Water Logging'],
  'Public event': PRESETS['Public Event'],
  Construction: PRESETS.Construction,
} as const satisfies Record<string, PredictionRequest>;

export default function Simulator({ events, onDemoEventSaved, onPrediction, onExecuteAction }: SimulatorProps) {
  const [preset, setPreset] = useState<keyof typeof PRESETS>('Vehicle Breakdown');
  const [form, setForm] = useState<PredictionRequest>({ ...PRESETS['Vehicle Breakdown'] });
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scenarioBPreset, setScenarioBPreset] = useState<keyof typeof COMPARE_PRESETS>('Accident off peak');
  const [comparison, setComparison] = useState<ScenarioCompareResult | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [agentDecision, setAgentDecision] = useState<AgentDecisionResult | null>(null);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [simulation, setSimulation] = useState<DigitalTwinResult | null>(null);
  const [simulationLoading, setSimulationLoading] = useState(false);
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const corridorOptions = useMemo(() => Array.from(new Set(events.map((event) => event.corridor))).slice(0, 50), [events]);
  const stationOptions = useMemo(() => Array.from(new Set(events.map((event) => event.police_station))).slice(0, 80), [events]);

  useEffect(() => {
    const canvas = mapCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let animationId = 0;
    const points = Array.from({ length: 28 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      dx: (Math.random() - 0.5) * 0.4,
      dy: (Math.random() - 0.5) * 0.4,
    }));
    const draw = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      for (let x = 0; x < canvas.width; x += 20) {
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x, canvas.height); context.stroke();
      }
      for (let y = 0; y < canvas.height; y += 20) {
        context.beginPath(); context.moveTo(0, y); context.lineTo(canvas.width, y); context.stroke();
      }
      points.forEach((point) => {
        point.x += point.dx; point.y += point.dy;
        if (point.x < 0 || point.x > canvas.width) point.dx *= -1;
        if (point.y < 0 || point.y > canvas.height) point.dy *= -1;
        context.fillStyle = 'rgba(0, 209, 255, 0.55)';
        context.beginPath(); context.arc(point.x, point.y, 1.5, 0, Math.PI * 2); context.fill();
      });
      const color = prediction?.severity_label === 'High' ? '#ba1a1a' : prediction?.severity_label === 'Medium' ? '#ffb10f' : '#00677f';
      context.strokeStyle = color; context.lineWidth = 2;
      context.beginPath(); context.arc(canvas.width / 2, canvas.height / 2, 18, 0, Math.PI * 2); context.stroke();
      context.fillStyle = '#1a1c1c'; context.font = '10px monospace';
      context.fillText(`TARGET: ${form.latitude.toFixed(4)} / ${form.longitude.toFixed(4)}`, 10, canvas.height - 12);
      animationId = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animationId);
  }, [form.latitude, form.longitude, prediction?.severity_label]);

  const loadPreset = (name: keyof typeof PRESETS) => {
    setPreset(name);
    setForm({ ...PRESETS[name] });
    setPrediction(null);
    setError(null);
    setSaveMessage(null);
    setSaveError(null);
    setAgentDecision(null);
    setAgentError(null);
    setSimulation(null);
    setSimulationError(null);
  };

  const runPrediction = async () => {
    setIsRunning(true);
    setError(null);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const result = await predictEvent(form) as PredictionResult;
      setPrediction(result);
      setAgentDecision(null);
      setSimulation(null);
      onPrediction(result);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Prediction failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const saveToDemoDashboard = async () => {
    if (!prediction) return;
    setIsSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const savedEvent = await createDemoEvent(form) as DemoEvent;
      setPrediction(savedEvent);
      onPrediction(savedEvent);
      await onDemoEventSaved();
      setSaveMessage('Demo event saved to dashboard.');
    } catch (requestError) {
      setSaveError(requestError instanceof Error ? requestError.message : 'Unable to save the demo event.');
    } finally {
      setIsSaving(false);
    }
  };

  const runComparison = async () => {
    setCompareLoading(true);
    setCompareError(null);
    try {
      setComparison(await compareScenarios(form, COMPARE_PRESETS[scenarioBPreset]) as ScenarioCompareResult);
    } catch (requestError) {
      setCompareError(requestError instanceof Error ? requestError.message : 'Scenario comparison failed.');
    } finally {
      setCompareLoading(false);
    }
  };

  const runCopilotAnalysis = async () => {
    setAgentLoading(true);
    setAgentError(null);
    try {
      setAgentDecision(await runAgentDecision(form) as AgentDecisionResult);
    } catch (requestError) {
      setAgentError(requestError instanceof Error ? requestError.message : 'Copilot analysis failed.');
    } finally {
      setAgentLoading(false);
    }
  };

  const runPlanSimulation = async () => {
    setSimulationLoading(true);
    setSimulationError(null);
    try {
      setSimulation(await simulateDigitalTwin({ base_event: form }) as DigitalTwinResult);
    } catch (requestError) {
      setSimulationError(requestError instanceof Error ? requestError.message : 'Scenario simulation failed.');
    } finally {
      setSimulationLoading(false);
    }
  };

  const severityColor = prediction?.severity_label === 'High' ? 'text-error' : prediction?.severity_label === 'Medium' ? 'text-tertiary' : 'text-primary';
  const preventiveDiversion = Boolean(
    prediction?.severity_label === 'High'
    && prediction.road_closure_probability < 0.5,
  );
  const diversionLabel = !prediction
    ? '--'
    : preventiveDiversion
      ? 'Preventive Diversion Recommended'
      : prediction.diversion_required
        ? 'Diversion Required'
        : 'Diversion Not Required';
  const explanationFactors = prediction?.prediction_explanation?.top_factors ?? [];

  return (
    <div className="space-y-6 select-none">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />
            <span className="font-mono text-[10px] text-primary uppercase font-bold tracking-widest">Prediction Simulator</span>
          </div>
          <h1 className="font-display text-[32px] font-bold text-on-surface leading-tight tracking-tight">Event Parameter Simulator</h1>
          <p className="font-sans text-sm text-on-surface-variant mt-1.5 max-w-2xl">Run an operational risk prediction from event-time conditions and generate reviewable recommendations.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={preset} onChange={(event) => loadPreset(event.target.value as keyof typeof PRESETS)} className="px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-sm text-xs font-sans font-bold">
            {Object.keys(PRESETS).map((name) => <option key={name}>{name}</option>)}
          </select>
          <button onClick={() => void runPrediction()} disabled={isRunning} className="px-4 py-2 bg-primary text-on-primary rounded-sm font-sans font-semibold text-xs shadow-md flex items-center gap-2 disabled:opacity-50">
            {isRunning ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            {isRunning ? 'Running Model...' : 'Run Prediction'}
          </button>
          <button onClick={() => void saveToDemoDashboard()} disabled={!prediction || isSaving} className="px-4 py-2 bg-surface-container-lowest border border-primary text-primary rounded-sm font-sans font-semibold text-xs shadow-sm flex items-center gap-2 disabled:opacity-40">
            {isSaving ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {isSaving ? 'Saving...' : 'Save to Demo Dashboard'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-4">
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="glass-panel rounded-sm flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-[2.5px] bg-primary-container" />
            <div className="p-4 border-b border-outline-variant flex items-center justify-between bg-surface">
              <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Sliders className="w-4 h-4 text-outline" /> Event Parameters</h3>
              <button onClick={() => loadPreset(preset)} title="Reset parameters" className="text-outline hover:text-primary"><RefreshCcw className="w-4 h-4" /></button>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 font-sans text-[10px] font-bold text-outline uppercase">Event Type
                  <select value={form.event_type} onChange={(event) => setForm({ ...form, event_type: event.target.value })} className="bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case"><option value="unplanned">Unplanned</option><option value="planned">Planned</option></select>
                </label>
                <label className="flex flex-col gap-1.5 font-sans text-[10px] font-bold text-outline uppercase">Event Cause
                  <select value={form.event_cause} onChange={(event) => setForm({ ...form, event_cause: event.target.value })} className="bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case">
                    {['vehicle_breakdown', 'accident', 'congestion', 'water_logging', 'tree_fall', 'construction', 'pot_holes', 'road_conditions', 'public_event', 'others'].map((cause) => <option key={cause} value={cause}>{cause.replaceAll('_', ' ')}</option>)}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(['latitude', 'longitude'] as const).map((field) => (
                  <label key={field} className="flex flex-col gap-1.5 font-sans text-[10px] font-bold text-outline uppercase">{field}
                    <div className="relative"><MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 text-outline w-3.5 h-3.5" /><input type="number" step="0.0001" value={form[field]} onChange={(event) => setForm({ ...form, [field]: Number(event.target.value) })} className="w-full pl-8 pr-2 py-2 bg-white border border-outline-variant rounded-sm font-mono text-xs text-on-surface" /></div>
                  </label>
                ))}
              </div>

              <label className="flex flex-col gap-1.5 font-sans text-[10px] font-bold text-outline uppercase">Affected Corridor
                <select value={form.corridor} onChange={(event) => setForm({ ...form, corridor: event.target.value })} className="bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case">
                  {!corridorOptions.includes(form.corridor) && <option>{form.corridor}</option>}
                  {corridorOptions.map((corridor) => <option key={corridor}>{corridor}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 font-sans text-[10px] font-bold text-outline uppercase">Police Station
                <select value={form.police_station} onChange={(event) => setForm({ ...form, police_station: event.target.value })} className="bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case">
                  {!stationOptions.includes(form.police_station) && <option>{form.police_station}</option>}
                  {stationOptions.map((station) => <option key={station}>{station}</option>)}
                </select>
              </label>

              <div className="flex flex-col gap-1.5 mt-1">
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Priority Level</label>
                <div className="flex bg-surface-container-low p-1 rounded-sm border border-outline-variant">
                  {(['Low', 'Medium', 'High', 'Unknown'] as PriorityLabel[]).map((priority) => <button key={priority} onClick={() => setForm({ ...form, priority })} className={`flex-1 py-1.5 font-sans text-[10px] font-bold rounded-xs ${form.priority === priority ? 'bg-white text-primary shadow-xs' : 'text-on-surface-variant'}`}>{priority}</button>)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Hour IST<input type="number" min="0" max="23" value={form.event_hour_ist} onChange={(event) => setForm({ ...form, event_hour_ist: Number(event.target.value) })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 font-mono text-xs text-on-surface" /></label>
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Month<input type="number" min="1" max="12" value={form.event_month_ist} onChange={(event) => setForm({ ...form, event_month_ist: Number(event.target.value) })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 font-mono text-xs text-on-surface" /></label>
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Weekday<select value={form.event_day_of_week_ist} onChange={(event) => setForm({ ...form, event_day_of_week_ist: event.target.value })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-2 py-2 text-[10px] text-on-surface normal-case">{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day) => <option key={day}>{day}</option>)}</select></label>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs font-semibold text-on-surface-variant">
                <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_weekend_ist} onChange={(event) => setForm({ ...form, is_weekend_ist: event.target.checked })} /> Weekend IST</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_peak_hour_ist} onChange={(event) => setForm({ ...form, is_peak_hour_ist: event.target.checked })} /> Peak Hour IST</label>
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-sm p-4 text-left">
            <h4 className="font-sans text-[10px] font-bold text-outline uppercase tracking-wider mb-3">Model Input Context</h4>
            <canvas ref={mapCanvasRef} width={420} height={120} className="w-full h-28 bg-surface border border-outline-variant rounded-sm" />
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col gap-5 text-left">
          {error && <div className="bg-error-container text-on-error-container border border-error/20 rounded-sm px-4 py-3 text-xs font-semibold">{error}</div>}
          {saveMessage && <div className="bg-primary-container/15 text-primary border border-primary/20 rounded-sm px-4 py-3 text-xs font-semibold">{saveMessage}</div>}
          {saveError && <div className="bg-error-container text-on-error-container border border-error/20 rounded-sm px-4 py-3 text-xs font-semibold">{saveError}</div>}
          <p className="font-sans text-[11px] text-on-surface-variant bg-surface border border-outline-variant rounded-sm px-4 py-3">Decision-support output. Final traffic-control decisions require officer verification.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="glass-panel rounded-sm p-5 relative overflow-hidden">
              <h4 className="font-sans text-[10px] font-bold text-outline uppercase tracking-wider flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-error" /> Rule-Based Operational Risk</h4>
              <div className="flex items-baseline gap-2 mt-3"><span className={`font-display text-[44px] font-bold leading-none ${severityColor}`}>{prediction ? `${prediction.risk_score} / 100` : '--'}</span><span className={`font-sans text-[10px] font-bold uppercase ${severityColor}`}>{prediction?.severity_label ?? 'Awaiting run'}</span></div>
              <p className="font-mono text-[9px] text-outline mt-2">Operational heuristic, independent of the ML probability.</p>
              <div className="w-full bg-surface-container h-1 mt-4 rounded-full overflow-hidden"><div className="bg-error h-full transition-all" style={{ width: `${prediction?.risk_score ?? 0}%` }} /></div>
            </div>
            <div className="glass-panel rounded-sm p-5 relative overflow-hidden">
              <h4 className="font-sans text-[10px] font-bold text-outline uppercase tracking-wider flex items-center gap-1"><BarChart className="w-3.5 h-3.5 text-primary" /> ML Closure Probability</h4>
              <div className="flex items-baseline gap-2 mt-3"><span className="font-display text-[44px] font-bold text-on-surface leading-none">{prediction ? Math.round(prediction.road_closure_probability * 100) : '--'}<span className="text-xl text-outline">%</span></span></div>
              <p className="font-mono text-[9px] text-outline mt-2">Probability from the trained road-closure classifier.</p>
              <div className="w-full bg-surface-container h-1 mt-4 rounded-full overflow-hidden"><div className="bg-primary h-full transition-all" style={{ width: `${(prediction?.road_closure_probability ?? 0) * 100}%` }} /></div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { icon: Clock, label: 'Estimated Handling Duration', value: prediction ? `${prediction.estimated_duration_minutes} minutes` : '--', helper: 'Operational estimate, not measured delay' },
              { icon: Users, label: 'Manpower', value: prediction ? `${prediction.manpower_required} officers` : '--' },
              { icon: TrafficCone, label: 'Barricades', value: prediction ? `${prediction.barricades_required} units` : '--' },
              { icon: ShieldAlert, label: 'Diversion Advisory', value: diversionLabel },
            ].map((metric) => {
              const Icon = metric.icon;
              return <div key={metric.label} className="glass-panel rounded-sm p-3"><Icon className="w-4 h-4 text-primary mb-2" /><div className="font-mono text-[9px] text-outline uppercase font-bold">{metric.label}</div><div className="font-sans text-xs font-bold mt-1">{metric.value}</div>{metric.helper && <div className="font-mono text-[8px] text-outline mt-1">{metric.helper}</div>}</div>;
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="glass-panel rounded-sm p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Truck className="w-4 h-4 text-primary" /> Extended Dispatch</h3>
                {prediction && <span className="font-mono text-[9px] text-primary font-bold">{prediction.response_priority_band}</span>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['Ambulances', prediction ? `${prediction.ambulance_required} units` : '--'],
                  ['Tow trucks', prediction ? `${prediction.tow_trucks_required} units` : '--'],
                  ['Field supervisor', prediction ? (prediction.field_supervisor_required ? 'Required' : 'Not required') : '--'],
                  ['Priority band', prediction?.response_priority_band ?? '--'],
                ].map(([label, value]) => (
                  <div key={label} className="bg-surface border border-outline-variant rounded-sm p-3">
                    <div className="font-mono text-[9px] text-outline uppercase font-bold">{label}</div>
                    <div className="font-sans text-xs font-bold text-on-surface mt-1">{value}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-sm p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Network className="w-4 h-4 text-primary" /> Historical Similarity</h3>
                <span className="font-mono text-[9px] text-outline font-bold">{prediction?.historical_similarity ? `${prediction.historical_similarity.similarity_score.toFixed(0)} / 100` : 'NO RUN'}</span>
              </div>
              {prediction?.historical_similarity ? (
                <div className="space-y-3">
                  <p className="font-sans text-[11px] text-on-surface-variant leading-relaxed">{prediction.historical_similarity.historical_pattern_summary}</p>
                  <div className="space-y-2">
                    {prediction.historical_similarity.top_matches.slice(0, 3).map((match) => (
                      <div key={match.id} className="flex items-center justify-between gap-3 bg-surface border border-outline-variant rounded-sm px-3 py-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-bold text-on-surface truncate">{match.event_cause.replaceAll('_', ' ')} · {match.corridor}</div>
                          <div className="font-sans text-[10px] text-outline truncate">{match.police_station} · {match.severity_label} · closure {match.requires_road_closure ? 'yes' : 'no'}</div>
                        </div>
                        <span className="font-mono text-[9px] font-bold text-primary shrink-0">{match.similarity_score.toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="font-sans text-xs text-outline">Run a prediction to compare against similar historical records.</p>
              )}
            </div>
          </div>

          <div className="glass-panel rounded-sm overflow-hidden">
            <div className="p-4 border-b border-outline-variant bg-surface flex flex-wrap items-center gap-3">
              <div className="mr-auto">
                <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Bot className="w-4 h-4 text-primary" /> AI Operations Copilot</h3>
                <p className="font-mono text-[9px] text-outline mt-1">Orchestrated decision-support agents, not autonomous enforcement.</p>
              </div>
              <button onClick={() => void runCopilotAnalysis()} disabled={agentLoading} className="px-3 py-2 bg-primary text-on-primary rounded-sm text-xs font-bold disabled:opacity-50">{agentLoading ? 'Running...' : 'Run Copilot Analysis'}</button>
            </div>
            {agentError && <p className="p-4 text-xs text-error bg-error-container/40">{agentError}</p>}
            {agentDecision ? (
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  {[
                    ['Traffic Risk Agent', agentDecision.traffic_risk_agent],
                    ['Resource Agent', agentDecision.resource_agent],
                    ['Diversion Agent', agentDecision.diversion_agent],
                    ['Learning Agent', agentDecision.learning_agent],
                  ].map(([title, module]) => (
                    <div key={title as string} className="bg-surface border border-outline-variant rounded-sm p-3">
                      <div className="font-mono text-[9px] text-primary uppercase font-bold">{title as string}</div>
                      <p className="font-sans text-[10px] text-on-surface-variant mt-1 leading-relaxed">{(module as { role: string }).role}</p>
                    </div>
                  ))}
                </div>
                <div className="bg-primary-container/10 border border-primary/20 rounded-sm p-3">
                  <div className="font-mono text-[9px] text-primary uppercase font-bold">Final Operator Summary</div>
                  <p className="font-sans text-xs font-semibold text-on-surface mt-1">{agentDecision.final_recommendation.operator_summary}</p>
                </div>
              </div>
            ) : (
              <p className="p-4 font-sans text-xs text-outline">Run the copilot to summarize traffic risk, resources, diversion posture, and feedback readiness.</p>
            )}
          </div>

          <div className="glass-panel rounded-sm overflow-hidden">
            <div className="p-4 border-b border-outline-variant bg-surface flex items-center justify-between">
              <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> Why this prediction?</h3>
              {prediction?.prediction_explanation && <span className="font-mono text-[9px] text-outline font-bold">{prediction.prediction_explanation.method === 'SHAP' ? 'SHAP' : 'MODEL CONTRIBUTION'}</span>}
            </div>
            {explanationFactors.length ? (
              <div className="divide-y divide-outline-variant/50">
                {explanationFactors.map((factor) => (
                  <div key={factor.feature} className="px-4 py-3 flex items-start gap-3">
                    <span className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${factor.direction === 'increases risk' ? 'bg-error' : 'bg-primary-container'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[10px] font-bold text-on-surface truncate">{factor.feature.replaceAll('_', ' ')}</span>
                        <span className={`font-mono text-[9px] font-bold shrink-0 ${factor.direction === 'increases risk' ? 'text-error' : 'text-primary'}`}>{factor.contribution >= 0 ? '+' : ''}{factor.contribution.toFixed(4)}</span>
                      </div>
                      <p className="font-sans text-[11px] text-on-surface-variant mt-1 leading-relaxed">{factor.human_readable_reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-5 font-sans text-xs text-on-surface-variant">Explanation unavailable for this prediction.</p>
            )}
          </div>

          <div className="glass-panel rounded-sm flex-1 overflow-hidden">
            <div className="p-4 border-b border-outline-variant bg-surface flex justify-between items-center">
              <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> Recommended Action Plan</h3>
              {prediction && <span className="font-mono text-[9px] text-primary font-bold">FASTAPI RESPONSE</span>}
            </div>
            {prediction ? prediction.action_plan.map((action, index) => (
              <div key={action} className="p-4 border-b border-outline-variant last:border-b-0 hover:bg-surface flex gap-4 items-start pl-6 group">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 text-xs font-bold font-mono text-primary">{String(index + 1).padStart(2, '0')}</div>
                <div className="flex-1"><h4 className="font-sans text-xs font-bold text-on-surface">{action}</h4><button onClick={() => onExecuteAction(action)} className="mt-2 text-primary font-sans text-[11px] font-bold uppercase tracking-wider hover:underline flex items-center gap-1">Acknowledge <ChevronRight className="w-3.5 h-3.5" /></button></div>
              </div>
            )) : (
              <div className="p-10 text-center"><Play className="w-7 h-7 text-outline mx-auto mb-3" /><p className="font-sans text-sm font-semibold">Run the model to generate a response plan.</p><p className="font-mono text-[10px] text-outline mt-1">No static recommendation is shown.</p></div>
            )}
          </div>

          <div className="glass-panel rounded-sm p-4 border-l-2 border-l-tertiary-container">
            <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider">Model limitations</h3>
            <p className="font-sans text-[11px] text-on-surface-variant mt-2 leading-relaxed">AstraFlow does not make road-closure decisions autonomously. It is a decision-support assistant. False positives and false negatives are possible. The model surfaces risk priority and explains drivers; traffic officers verify context before action.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 font-mono text-[9px] text-outline">
              <span>ML target: road closure probability</span>
              <span>Rule engine: severity, handling duration, manpower, barricades, diversion and action plan</span>
              <span>No ground-truth traffic speed/delay label is available in the dataset.</span>
            </div>
          </div>

          <div className="glass-panel rounded-sm overflow-hidden">
            <div className="p-4 border-b border-outline-variant bg-surface flex flex-wrap items-center gap-2">
              <div className="mr-auto"><h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider">Compare Scenarios</h3><p className="font-mono text-[9px] text-outline mt-1">Current form = Scenario A</p></div>
              <select value={scenarioBPreset} onChange={(event) => setScenarioBPreset(event.target.value as keyof typeof COMPARE_PRESETS)} className="px-3 py-2 bg-white border border-outline-variant rounded-sm text-xs font-bold">
                {Object.keys(COMPARE_PRESETS).map((name) => <option key={name}>{name}</option>)}
              </select>
              <button onClick={() => void runComparison()} disabled={compareLoading} className="px-3 py-2 bg-primary text-on-primary rounded-sm text-xs font-bold disabled:opacity-50">{compareLoading ? 'Comparing...' : 'Compare Scenarios'}</button>
            </div>
            {compareError && <p className="p-4 text-xs text-error bg-error-container/40">{compareError}</p>}
            {comparison ? (
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {([['A', comparison.scenario_a], ['B', comparison.scenario_b]] as const).map(([label, scenario]) => (
                    <div key={label} className="bg-surface border border-outline-variant rounded-sm p-3">
                      <div className="font-mono text-[9px] text-outline font-bold">SCENARIO {label}</div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 font-sans text-[10px] text-on-surface-variant">
                        <span>Closure <strong className="text-on-surface">{Math.round(scenario.road_closure_probability * 100)}%</strong></span><span>Risk <strong className="text-on-surface">{scenario.risk_score}/100</strong></span>
                        <span>Severity <strong className="text-on-surface">{scenario.severity_label}</strong></span><span>Duration <strong className="text-on-surface">{scenario.estimated_duration_minutes} min</strong></span>
                        <span>Officers <strong className="text-on-surface">{scenario.manpower_required}</strong></span><span>Barricades <strong className="text-on-surface">{scenario.barricades_required}</strong></span>
                        <span className="col-span-2">Diversion <strong className="text-on-surface">{scenario.diversion_required ? 'Recommended' : 'Not required'}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="font-sans text-xs font-semibold text-primary">{comparison.comparison.summary}</p>
              </div>
            ) : <p className="p-4 font-sans text-xs text-outline">Choose a Scenario B preset to compare against the current form.</p>}
          </div>

          <div className="glass-panel rounded-sm overflow-hidden">
            <div className="p-4 border-b border-outline-variant bg-surface flex flex-wrap items-center gap-3">
              <div className="mr-auto">
                <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><GitCompare className="w-4 h-4 text-primary" /> Scenario Simulation</h3>
                <p className="font-mono text-[9px] text-outline mt-1">Digital-twin-lite scenario simulation prototype</p>
              </div>
              <button onClick={() => void runPlanSimulation()} disabled={simulationLoading} className="px-3 py-2 bg-primary text-on-primary rounded-sm text-xs font-bold disabled:opacity-50">{simulationLoading ? 'Simulating...' : 'Run Plan A/B/C Simulation'}</button>
            </div>
            {simulationError && <p className="p-4 text-xs text-error bg-error-container/40">{simulationError}</p>}
            {simulation ? (
              <div className="p-4 space-y-4">
                <p className="font-sans text-[11px] text-on-surface-variant">{simulation.disclaimer}</p>
                <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
                  {simulation.plans.map((plan) => {
                    const recommended = simulation.recommended_plan?.plan_name === plan.plan_name;
                    return (
                      <div key={plan.plan_name} className={`rounded-sm border p-3 bg-surface ${recommended ? 'border-primary shadow-sm' : 'border-outline-variant'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-sans text-xs font-bold text-on-surface">{plan.plan_name}</h4>
                          <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded-sm ${recommended ? 'bg-primary text-on-primary' : 'bg-surface-container text-outline'}`}>RANK {plan.rank}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          {[
                            ['Officers', plan.manpower],
                            ['Barricades', plan.barricades],
                            ['Ambulance', plan.ambulance_required],
                            ['Tow trucks', plan.tow_trucks_required],
                            ['Cost score', plan.estimated_operational_cost_score],
                            ['Residual risk', plan.estimated_congestion_risk_after_plan],
                            ['Safety score', plan.estimated_safety_score],
                            ['Load score', plan.resource_load_score],
                          ].map(([label, value]) => (
                            <div key={label} className="border border-outline-variant rounded-sm px-2 py-1.5">
                              <div className="font-mono text-[8px] text-outline uppercase font-bold">{label}</div>
                              <div className="font-sans text-xs font-bold text-on-surface">{value}</div>
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-1 gap-2 mt-3 font-sans text-[10px] text-on-surface-variant">
                          <p><strong className="text-primary">Pros:</strong> {plan.pros.join('; ')}</p>
                          <p><strong className="text-error">Cons:</strong> {plan.cons.join('; ')}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="font-sans text-xs font-semibold text-primary">{simulation.summary}</p>
                <p className="font-mono text-[9px] text-outline">Prototype scenario comparison; not measured traffic microsimulation.</p>
              </div>
            ) : (
              <p className="p-4 font-sans text-xs text-outline">Use the current simulator event as the base event for Plan A/B/C comparison.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
