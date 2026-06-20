import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronRight,
  HardHat,
  MoreVertical,
  Slash,
} from 'lucide-react';

import AsyncPanel from './AsyncPanel';
import type { Corridor, DashboardSummary, EventRecord, MonitoringSummary } from '../types';

interface NetworkOverviewProps {
  summary: DashboardSummary | null;
  events: EventRecord[];
  corridors: Corridor[];
  monitoring: MonitoringSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectCorridor: (id: string) => void;
  onNavigateToLiveMap: () => void;
  onNavigateToSimulator: () => void;
}

export default function NetworkOverview({
  summary,
  events,
  corridors,
  monitoring,
  loading,
  error,
  onRetry,
  onSelectCorridor,
  onNavigateToLiveMap,
  onNavigateToSimulator,
}: NetworkOverviewProps) {
  const [selectedDonutSegment, setSelectedDonutSegment] = useState<string | null>(null);

  if (loading || error || !summary) {
    return <AsyncPanel loading={loading} error={error} onRetry={onRetry} label="network overview" />;
  }

  const total = summary.total_events || 1;
  const distributionSegments = [
    { label: 'Unplanned', value: Math.round((summary.unplanned_events / total) * 100), color: '#00d1ff', amount: summary.unplanned_events },
    { label: 'Planned', value: Math.round((summary.planned_events / total) * 100), color: '#bbc9cf', amount: summary.planned_events },
    { label: 'Closures', value: Math.round((summary.road_closure_events / total) * 100), color: '#ba1a1a', amount: summary.road_closure_events },
  ];
  const stats = [
    { id: 'active', title: 'Dataset Events', value: summary.total_events, icon: Activity, border: 'border-t-2 border-t-primary-container' },
    { id: 'planned', title: 'Planned Works', value: summary.planned_events, icon: HardHat, border: 'border-t border-t-outline-variant' },
    { id: 'unplanned', title: 'Unplanned Incidents', value: summary.unplanned_events, icon: AlertTriangle, border: 'border-t-2 border-t-tertiary-container' },
    { id: 'closures', title: 'Recorded Closures', value: summary.road_closure_events, icon: Slash, border: 'border-t-2 border-t-error' },
  ];
  const severities = [
    { label: 'Low', count: summary.low_severity_events, className: 'bg-surface-container-high/80 group-hover:bg-primary-container/20' },
    { label: 'Medium', count: summary.medium_severity_events, className: 'bg-tertiary-container/50 group-hover:bg-tertiary-container/85' },
    { label: 'High', count: summary.high_severity_events, className: 'bg-error/70 group-hover:bg-error' },
  ];
  const maxSeverity = Math.max(...severities.map((item) => item.count), 1);
  const selectedSegment = distributionSegments.find((segment) => segment.label === selectedDonutSegment);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 select-none">
        <div>
          <h1 className="font-display text-[32px] font-bold text-on-surface leading-tight tracking-tight">Network Overview</h1>
          <p className="font-sans text-sm text-on-surface-variant mt-1.5">Live dataset analytics from the AstraFlow backend.</p>
        </div>
        <div className="flex items-center gap-2 bg-surface-container-lowest border border-outline-variant rounded-sm px-3 py-1.5 shadow-sm">
          <Calendar className="w-4 h-4 text-on-surface-variant" />
          <span className="font-mono text-xs text-on-surface font-medium">Full Event Dataset</span>
          <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant ml-2" />
        </div>
      </div>

      {monitoring && (
        <div className="glass-panel rounded-sm px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-l-3 border-l-primary-container">
          <span className="font-sans text-xs font-bold text-on-surface">Model Monitoring</span>
          <span className="font-mono text-[10px] text-outline">Version <strong className="text-on-surface">{monitoring.model_version}</strong></span>
          <span className="font-mono text-[10px] text-outline">Predictions <strong className="text-on-surface">{monitoring.total_prediction_requests}</strong></span>
          <span className="font-mono text-[10px] text-outline">Avg latency <strong className="text-on-surface">{monitoring.average_latency_ms.toFixed(1)} ms</strong></span>
          <span className="font-mono text-[10px] text-outline">Errors <strong className={monitoring.error_count ? 'text-error' : 'text-on-surface'}>{monitoring.error_count}</strong></span>
          <span className="ml-auto font-mono text-[9px] font-bold uppercase text-primary flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse" />{monitoring.service_status}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.id} className={`glass-panel rounded-sm p-5 flex flex-col justify-between h-32 relative overflow-hidden transition-all duration-300 hover:translate-y-[-2px] ${stat.border} ${stat.id === 'closures' ? 'bg-error-container/10' : ''}`}>
              <div className={`absolute right-[-10%] top-[-10%] w-20 h-20 rounded-full blur-xl opacity-20 ${stat.id === 'active' ? 'bg-primary-container' : stat.id === 'unplanned' ? 'bg-tertiary-container' : stat.id === 'closures' ? 'bg-error' : 'bg-outline'}`} />
              <div className="flex justify-between items-start z-10">
                <span className="font-sans text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{stat.title}</span>
                <Icon className={`w-5 h-5 ${stat.id === 'active' ? 'text-primary' : stat.id === 'unplanned' ? 'text-tertiary-container' : stat.id === 'closures' ? 'text-error' : 'text-outline'}`} />
              </div>
              <div className="flex items-end justify-between z-10">
                <span className={`font-display text-4xl font-bold tracking-tight ${stat.id === 'closures' ? 'text-error' : 'text-on-surface'}`}>{stat.value.toLocaleString()}</span>
                {stat.id === 'closures' && <button onClick={onNavigateToLiveMap} className="bg-surface-container-lowest border border-error text-error px-2 py-1 rounded-sm font-mono text-[9px] font-bold hover:bg-error/5">VIEW MAP</button>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6 min-h-96">
          <div className="glass-panel rounded-sm p-5 flex flex-col justify-between">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-display text-base font-bold text-on-surface">Event Distribution</h3>
              <MoreVertical className="w-4.5 h-4.5 text-on-surface-variant" />
            </div>
            <div className="flex-1 relative flex items-center justify-center py-4 select-none">
              <div className="relative w-48 h-48 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  {[38, 28, 18].map((radius, index) => {
                    const circumference = 2 * Math.PI * radius;
                    const segment = distributionSegments[index];
                    return (
                      <g key={segment.label}>
                        <circle cx="50" cy="50" r={radius} stroke={`${segment.color}33`} strokeWidth="8" fill="none" />
                        <circle cx="50" cy="50" r={radius} stroke={segment.color} strokeWidth="8" fill="none" strokeDasharray={circumference} strokeDashoffset={circumference - (circumference * segment.value) / 100} className="cursor-pointer transition-all duration-700" onMouseEnter={() => setSelectedDonutSegment(segment.label)} onMouseLeave={() => setSelectedDonutSegment(null)} />
                      </g>
                    );
                  })}
                </svg>
                <div className="absolute text-center bg-white/80 p-2 rounded-full backdrop-blur-xs shadow-xs">
                  <span className="font-display text-2xl font-bold text-on-surface block leading-none">{(selectedSegment?.amount ?? summary.total_events).toLocaleString()}</span>
                  <span className="font-mono text-[9px] text-outline font-bold uppercase tracking-wider block mt-1">{selectedSegment?.label ?? 'TOTAL'}</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-2 font-mono text-[10px] text-on-surface-variant font-medium">
              {distributionSegments.map((segment) => (
                <div key={segment.label} className={`flex items-center gap-2 p-1.5 rounded-sm ${selectedDonutSegment === segment.label ? 'bg-surface-container-low font-bold' : ''}`}>
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: segment.color }} />
                  <span>{segment.label} ({segment.value}%)</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-sm p-5 flex flex-col justify-between">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-display text-base font-bold text-on-surface">Severity Index</h3>
              <span className="px-2 py-0.5 bg-surface-container-high rounded-full text-[9px] font-mono font-bold text-on-surface-variant">LIVE</span>
            </div>
            <p className="font-sans text-[11px] text-on-surface-variant mb-4">Rule-based severity distribution across all cleaned events.</p>
            <div className="flex-1 flex items-end h-56 gap-4 pb-2 border-b border-outline-variant px-4">
              {severities.map((severity) => (
                <div key={severity.label} className="w-1/3 h-full flex flex-col justify-end items-center gap-1.5 group cursor-pointer">
                  <div className={`w-full rounded-t-sm relative transition-all duration-300 ${severity.className}`} style={{ height: `${Math.max(12, (severity.count / maxSeverity) * 100)}%` }}>
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 font-mono text-[10px] bg-on-surface text-white py-0.5 px-1.5 rounded-sm font-bold">{severity.count.toLocaleString()}</div>
                  </div>
                  <span className={`font-mono text-[10px] font-bold ${severity.label === 'High' ? 'text-error' : 'text-outline'}`}>{severity.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-1 border-t border-outline-variant/30 text-center">
              <button onClick={onNavigateToSimulator} className="text-primary font-sans text-[11px] font-bold hover:underline">Run an operational risk prediction &raquo;</button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 glass-panel rounded-sm flex flex-col h-96 overflow-hidden">
          <div className="p-4 border-b border-outline-variant bg-surface-container-lowest/50 flex justify-between items-center">
            <h3 className="font-display text-sm font-bold text-on-surface">Top Event Corridors</h3>
            <span className="font-sans text-[10px] text-outline uppercase tracking-wider font-bold">Event Count</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {corridors.map((corridor) => (
              <div key={corridor.id} onClick={() => onSelectCorridor(corridor.id)} className="p-3 rounded-sm hover:bg-surface-container-low cursor-pointer border border-transparent hover:border-outline-variant flex items-center justify-between group">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-sm flex items-center justify-center font-mono font-bold text-[10px] shrink-0 ${corridor.status === 'Severely Congested' ? 'bg-error-container text-on-error-container' : corridor.status === 'Degraded' ? 'bg-tertiary-fixed text-on-tertiary-container' : 'bg-surface-container-high text-on-surface'}`}>{corridor.id.replace('COR-', '#')}</div>
                  <div className="min-w-0">
                    <div className="font-sans text-xs font-bold text-on-surface group-hover:text-primary truncate">{corridor.name}</div>
                    <div className="font-mono text-[10px] text-on-surface-variant mt-0.5">{corridor.delay} · {corridor.metric}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-outline opacity-0 group-hover:opacity-100" />
              </div>
            ))}
          </div>
          <div className="p-3 bg-surface-container-lowest border-t border-outline-variant text-center">
            <button onClick={onNavigateToLiveMap} className="text-xs font-sans font-bold text-primary hover:underline">Inspect {events.length.toLocaleString()} loaded markers &raquo;</button>
          </div>
        </div>
      </div>
    </div>
  );
}
