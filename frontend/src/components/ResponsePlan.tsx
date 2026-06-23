import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Clock,
  Library,
  LoaderCircle,
  PlayCircle,
  Send,
  ShieldCheck,
  TrafficCone,
  Users,
} from 'lucide-react';

import { getFeedbackSummary, submitPostEventFeedback } from '../services/api';
import type { FeedbackSummary } from '../types';
import type { PredictionResult } from '../types';

interface ResponsePlanProps {
  prediction: PredictionResult | null;
  onOpenSimulator: () => void;
}

export default function ResponsePlan({ prediction, onOpenSimulator }: ResponsePlanProps) {
  const [feedbackSummary, setFeedbackSummary] = useState<FeedbackSummary | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackForm, setFeedbackForm] = useState({
    actual_road_closure: false,
    actual_handling_duration_minutes: 45,
    actual_manpower_used: 4,
    actual_barricades_used: 2,
    diversion_used: false,
    operator_notes: '',
  });

  const loadFeedbackSummary = async () => {
    try {
      setFeedbackSummary(await getFeedbackSummary() as FeedbackSummary);
    } catch {
      setFeedbackSummary(null);
    }
  };

  useEffect(() => {
    void loadFeedbackSummary();
  }, []);

  const submitFeedback = async () => {
    setFeedbackLoading(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await submitPostEventFeedback({
        event_id: 'latest_simulator_prediction',
        ...feedbackForm,
      });
      setFeedbackSuccess('Feedback captured for future model improvement.');
      await loadFeedbackSummary();
    } catch (requestError) {
      setFeedbackError(requestError instanceof Error ? requestError.message : 'Unable to submit feedback.');
    } finally {
      setFeedbackLoading(false);
    }
  };

  const preventiveDiversion = Boolean(
    prediction?.severity_label === 'High'
    && prediction.road_closure_probability < 0.5,
  );
  const diversionLabel = preventiveDiversion
    ? 'Preventive Diversion Recommended'
    : prediction?.diversion_required
      ? 'Diversion Required'
      : 'Diversion Not Required';

  return (
    <div className="space-y-6 text-left select-none">
      <div>
        <h1 className="font-display text-[32px] font-bold text-on-surface leading-tight tracking-tight">SOP &amp; Emergency Response Plans</h1>
        <p className="font-sans text-sm text-on-surface-variant mt-1.5">The latest prediction simulator recommendation, ready for traffic-police review.</p>
      </div>

      {!prediction ? (
        <div className="glass-panel rounded-sm p-12 min-h-80 flex flex-col items-center justify-center text-center">
          <Library className="w-9 h-9 text-outline mb-4" />
          <h2 className="font-display text-lg font-bold text-on-surface">No response plan yet</h2>
          <p className="font-sans text-xs text-on-surface-variant mt-2 max-w-md">Run an event through the simulator to populate this page with backend-generated recommendations.</p>
          <button onClick={onOpenSimulator} className="mt-5 bg-primary text-on-primary text-xs font-bold py-2.5 px-4 rounded-sm flex items-center gap-2"><PlayCircle className="w-4 h-4" /> Open Simulator</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-on-surface flex items-center gap-2"><Library className="w-5 h-5 text-primary" /> Action Grid</h3>
              <span className="font-mono text-[9px] text-outline bg-surface-container px-2 py-0.5 rounded-sm border border-outline-variant font-bold">FASTAPI RECOMMENDATION</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {prediction.action_plan.map((action, index) => (
                <div key={action} className={`glass-panel rounded-sm p-4.5 flex flex-col justify-between h-48 border-t-2 hover:translate-y-[-2px] transition-transform ${prediction.severity_label === 'High' ? 'border-t-error' : prediction.severity_label === 'Medium' ? 'border-t-tertiary-container' : 'border-t-primary-container'}`}>
                  <div>
                    <div className="flex justify-between items-center text-[10px] mb-2.5">
                      <span className="font-mono text-outline font-bold">PLAN-{String(index + 1).padStart(2, '0')}</span>
                      <span className="px-2 py-0.5 rounded-sm text-[9px] font-bold tracking-wide uppercase bg-primary-container/20 text-primary border border-primary/10">Ready</span>
                    </div>
                    <h4 className="font-display text-xs font-bold text-on-surface leading-relaxed">{action}</h4>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-outline-variant/30 text-[10px] text-outline font-mono font-bold"><span>STEP {index + 1} OF {prediction.action_plan.length}</span><CheckSquare className="w-4 h-4 text-primary" /></div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 glass-panel rounded-sm p-5 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-outline-variant"><ShieldCheck className="w-5 h-5 text-primary" /><h3 className="font-display text-sm font-bold text-on-surface">Dispatch Requirements</h3></div>
            <ul className="space-y-3 font-sans text-xs text-on-surface-variant font-medium">
              <li className="flex items-start gap-2.5"><Users className="w-4 h-4 text-primary shrink-0" /><span>Deploy <strong>{prediction.manpower_required}</strong> traffic officers.</span></li>
              <li className="flex items-start gap-2.5"><TrafficCone className="w-4 h-4 text-primary shrink-0" /><span>Stage <strong>{prediction.barricades_required} units</strong> of barricades.</span></li>
              <li className="flex items-start gap-2.5"><Clock className="w-4 h-4 text-primary shrink-0" /><span>Estimated Handling Duration, not measured traffic delay: <strong>{prediction.estimated_duration_minutes} minutes</strong>.</span></li>
              <li className="flex items-start gap-2.5"><CheckSquare className="w-4 h-4 text-primary shrink-0" /><span>Diversion advisory: <strong>{diversionLabel}</strong>.</span></li>
            </ul>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="bg-surface p-3 border border-outline-variant rounded-sm"><div className="font-mono text-[9px] text-outline font-bold uppercase">Rule-Based Operational Risk</div><div className="font-display text-2xl font-bold text-on-surface mt-1">{prediction.risk_score} / 100</div></div>
              <div className="bg-surface p-3 border border-outline-variant rounded-sm"><div className="font-mono text-[9px] text-outline font-bold uppercase">ML Closure Probability</div><div className="font-display text-2xl font-bold text-on-surface mt-1">{Math.round(prediction.road_closure_probability * 100)}%</div></div>
            </div>
            <button onClick={onOpenSimulator} className="w-full bg-primary text-on-primary text-xs font-sans font-bold py-2.5 rounded-sm shadow-sm flex items-center justify-center gap-1.5"><PlayCircle className="w-4 h-4" /> Run Another Prediction</button>
          </div>
        </div>
      )}

      <div className="glass-panel rounded-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant bg-surface flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider">Post-Event Feedback</h3>
            <p className="font-sans text-[11px] text-on-surface-variant mt-1">Feedback Capture Loop. MVP captures feedback; automatic retraining is future scope.</p>
          </div>
          {feedbackSummary && <span className="font-mono text-[9px] text-outline font-bold">{feedbackSummary.feedback_count} records captured</span>}
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="flex items-center gap-2 bg-surface border border-outline-variant rounded-sm px-3 py-2 text-xs font-semibold text-on-surface-variant">
              <input type="checkbox" checked={feedbackForm.actual_road_closure} onChange={(event) => setFeedbackForm({ ...feedbackForm, actual_road_closure: event.target.checked })} />
              Actual road closure used
            </label>
            <label className="flex items-center gap-2 bg-surface border border-outline-variant rounded-sm px-3 py-2 text-xs font-semibold text-on-surface-variant">
              <input type="checkbox" checked={feedbackForm.diversion_used} onChange={(event) => setFeedbackForm({ ...feedbackForm, diversion_used: event.target.checked })} />
              Diversion used
            </label>
            <label className="font-sans text-[10px] font-bold text-outline uppercase">Actual handling duration
              <input type="number" min="0" value={feedbackForm.actual_handling_duration_minutes} onChange={(event) => setFeedbackForm({ ...feedbackForm, actual_handling_duration_minutes: Number(event.target.value) })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 font-mono text-xs text-on-surface" />
            </label>
            <label className="font-sans text-[10px] font-bold text-outline uppercase">Actual manpower used
              <input type="number" min="0" value={feedbackForm.actual_manpower_used} onChange={(event) => setFeedbackForm({ ...feedbackForm, actual_manpower_used: Number(event.target.value) })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 font-mono text-xs text-on-surface" />
            </label>
            <label className="font-sans text-[10px] font-bold text-outline uppercase">Actual barricades used
              <input type="number" min="0" value={feedbackForm.actual_barricades_used} onChange={(event) => setFeedbackForm({ ...feedbackForm, actual_barricades_used: Number(event.target.value) })} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 font-mono text-xs text-on-surface" />
            </label>
            <label className="font-sans text-[10px] font-bold text-outline uppercase md:col-span-2">Operator notes
              <textarea value={feedbackForm.operator_notes} onChange={(event) => setFeedbackForm({ ...feedbackForm, operator_notes: event.target.value })} className="mt-1.5 w-full min-h-20 bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface" placeholder="Add field observations after the event..." />
            </label>
            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <button onClick={() => void submitFeedback()} disabled={feedbackLoading} className="bg-primary text-on-primary text-xs font-sans font-bold py-2.5 px-4 rounded-sm shadow-sm flex items-center gap-1.5 disabled:opacity-50">
                {feedbackLoading ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Submit Feedback
              </button>
              {feedbackSuccess && <span className="text-xs font-semibold text-primary">{feedbackSuccess}</span>}
              {feedbackError && <span className="text-xs font-semibold text-error">{feedbackError}</span>}
            </div>
          </div>

          <div className="lg:col-span-4 bg-surface border border-outline-variant rounded-sm p-4">
            <div className="font-mono text-[9px] text-outline uppercase font-bold mb-3">Feedback Summary</div>
            {feedbackSummary ? (
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['Count', feedbackSummary.feedback_count],
                  ['Closure rate', `${Math.round(feedbackSummary.closure_rate_from_feedback * 100)}%`],
                  ['Avg duration', `${feedbackSummary.average_actual_duration} min`],
                  ['Avg officers', feedbackSummary.average_manpower_used],
                  ['Avg barricades', feedbackSummary.average_barricades_used],
                ].map(([label, value]) => (
                  <div key={label} className="border border-outline-variant rounded-sm p-2">
                    <div className="font-mono text-[8px] text-outline uppercase font-bold">{label}</div>
                    <div className="font-sans text-xs font-bold text-on-surface mt-1">{value}</div>
                  </div>
                ))}
                <p className="col-span-2 text-[10px] text-on-surface-variant leading-relaxed">{feedbackSummary.note}</p>
              </div>
            ) : (
              <p className="text-xs text-outline">No feedback summary available yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
