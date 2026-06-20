import { useState } from 'react';
import { Activity, Download, MapPinned, TrendingUp, Waves } from 'lucide-react';

import AsyncPanel from './AsyncPanel';
import type { HotspotItem, HotspotsResponse, OperationalKpis } from '../types';

interface HotspotAnalyticsProps {
  hotspots: HotspotsResponse | null;
  kpis: OperationalKpis | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onExport: () => void;
}

function RankedBars({ items, colorClass }: { items: HotspotItem[]; colorClass: string }) {
  const maximum = items[0]?.event_count || 1;
  return (
    <div className="space-y-3">
      {items.slice(0, 7).map((item, index) => (
        <div key={item.name} className="group">
          <div className="flex justify-between items-center mb-1 font-mono text-[10px]">
            <span className="font-bold text-on-surface truncate pr-3">{String(index + 1).padStart(2, '0')} · {item.name.replaceAll('_', ' ')}</span>
            <span className="text-outline font-bold">{item.event_count.toLocaleString()}</span>
          </div>
          <div className="w-full bg-surface-container h-2 rounded-sm overflow-hidden">
            <div className={`h-full rounded-sm transition-all duration-700 ${colorClass}`} style={{ width: `${Math.max(4, (item.event_count / maximum) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function HotspotAnalytics({ hotspots, kpis, loading, error, onRetry, onExport }: HotspotAnalyticsProps) {
  const [selectedCategory, setSelectedCategory] = useState<'corridors' | 'stations' | 'causes'>('corridors');

  if (loading || error || !hotspots) {
    return <AsyncPanel loading={loading} error={error} onRetry={onRetry} label="hotspot analytics" />;
  }

  const categoryItems = selectedCategory === 'corridors'
    ? hotspots.top_corridors
    : selectedCategory === 'stations'
      ? hotspots.top_police_stations
      : hotspots.top_event_causes;
  const maximum = categoryItems[0]?.event_count || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 select-none">
        <div>
          <h1 className="font-display text-[32px] font-bold text-on-surface leading-tight tracking-tight">Hotspot Analytics</h1>
          <p className="font-sans text-sm text-on-surface-variant mt-1.5">Backend-ranked corridor, police-station, and event-cause concentrations.</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <div className="glass-panel px-4 py-2 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-primary-container animate-pulse" />
            <span className="font-mono text-on-surface">FastAPI Sync: Active</span>
          </div>
          <button onClick={onExport} className="bg-surface-container-lowest border border-outline-variant px-4 py-2 rounded-sm text-xs font-sans font-bold hover:bg-surface flex items-center gap-1.5 shadow-sm">
            <Download className="w-4 h-4 text-outline" /> Export Data
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 select-none">
        <div className="glass-panel rounded-sm p-5 flex flex-col relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-primary-container" />
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><TrendingUp className="w-4.5 h-4.5 text-primary" /> Top Event Causes</h3>
            <span className="font-mono text-[10px] text-outline font-bold">EVENT COUNT</span>
          </div>
          <RankedBars items={hotspots.top_event_causes} colorClass="bg-primary-container/75 group-hover:bg-primary" />
        </div>

        <div className="glass-panel rounded-sm p-5 flex flex-col relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-tertiary-container" />
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Waves className="w-4.5 h-4.5 text-tertiary" /> Police Station Load</h3>
            <span className="text-primary text-xs font-semibold font-mono">TOP 7</span>
          </div>
          <RankedBars items={hotspots.top_police_stations} colorClass="bg-tertiary-container/70 group-hover:bg-tertiary-container" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4 text-left">
          <div className="flex items-center justify-between select-none">
            <h3 className="font-display text-lg font-bold text-on-surface">Comparative Hotspot Distribution</h3>
            <div className="flex bg-surface-container p-1 rounded-sm border border-outline-variant">
              {(['corridors', 'stations', 'causes'] as const).map((category) => (
                <button key={category} onClick={() => setSelectedCategory(category)} className={`px-3 py-1.5 rounded-xs text-[10px] font-bold capitalize ${selectedCategory === category ? 'bg-white text-primary shadow-xs' : 'text-outline'}`}>{category}</button>
              ))}
            </div>
          </div>

          <div className="data-card rounded-sm p-5 h-[360px] flex items-end gap-3 border border-outline-variant bg-surface-container-lowest">
            {categoryItems.slice(0, 10).map((item, index) => {
              const height = Math.max(8, (item.event_count / maximum) * 100);
              return (
                <div key={item.name} className="flex-1 h-full flex flex-col justify-end items-center group min-w-0">
                  <span className="font-mono text-[9px] font-bold text-on-surface mb-1 opacity-0 group-hover:opacity-100">{item.event_count}</span>
                  <div className={`w-full rounded-t-sm transition-all duration-500 ${index === 0 ? 'bg-error/75' : index < 4 ? 'bg-tertiary-container/70' : 'bg-primary-container/55'}`} style={{ height: `${height}%` }} />
                  <span title={item.name} className="font-mono text-[8px] text-outline font-bold mt-2 w-full truncate text-center">{item.name.replaceAll('_', ' ')}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-1 text-left">
          <h3 className="font-display text-lg font-bold text-on-surface mb-4 select-none">Critical Corridors</h3>
          <div className="data-card rounded-sm overflow-hidden flex flex-col h-[calc(100%-2.3rem)]">
            <div className="bg-surface-container-low px-4 py-3 border-b border-outline-variant flex justify-between items-center">
              <span className="font-sans text-[10px] text-outline uppercase tracking-wider font-bold">Corridor / Rank</span>
              <span className="font-sans text-[10px] text-outline uppercase tracking-wider font-bold">Events</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {hotspots.top_corridors.map((corridor, index) => (
                <div key={corridor.name} className="flex items-center justify-between p-3 hover:bg-surface-container-low rounded-sm transition-colors group">
                  <div className="min-w-0"><div className="font-mono text-xs font-bold text-on-surface group-hover:text-primary truncate">{corridor.name}</div><div className="text-[10px] font-sans text-on-surface-variant font-medium mt-0.5">Dataset rank #{index + 1}</div></div>
                  <span className={`text-[10px] font-sans font-bold px-2 py-1 rounded-sm ${index === 0 ? 'bg-error-container text-on-error-container' : index < 4 ? 'bg-surface-container-highest text-on-surface' : 'bg-primary-container/15 text-primary'}`}>{corridor.event_count.toLocaleString()}</span>
                </div>
              ))}
            </div>
            <div className="bg-surface border-t border-outline-variant p-3.5 text-center text-xs font-sans font-bold text-primary"><MapPinned className="inline w-4 h-4 mr-1" /> Aggregated from cleaned events</div>
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-sm px-4 py-3 flex items-center gap-3 text-xs text-on-surface-variant">
        <Activity className="w-4 h-4 text-primary" /> Charts show event counts, not inferred congestion delay or live traffic speed.
      </div>

      {kpis && (
        <div className="space-y-3">
          <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold text-on-surface">Operational KPI Proxies</h3><span className="font-mono text-[9px] text-outline font-bold">NOT OFFICIAL GOVERNMENT KPIs</span></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Road closure rate', `${kpis.road_closure_rate_percent.toFixed(2)}%`],
              ['High severity', kpis.high_severity_count.toLocaleString()],
              ['Peak-hour incidents', kpis.peak_hour_incidents.toLocaleString()],
              ['Proxy secondary risk', kpis.proxy_secondary_risk_events.toLocaleString()],
              ['Top corridor', kpis.top_corridor_by_volume],
              ['Top police station', kpis.top_police_station_by_volume],
              ['Est. manpower load', `${kpis.resource_load_estimate.estimated_total_manpower_required.toLocaleString()} officer-units`],
              ['Est. barricade load', `${kpis.resource_load_estimate.estimated_total_barricades_required.toLocaleString()} units`],
            ].map(([label, value]) => <div key={label} className="glass-panel rounded-sm p-3"><div className="font-mono text-[9px] uppercase text-outline font-bold">{label}</div><div className="font-sans text-sm font-bold text-on-surface mt-1 truncate" title={value}>{value}</div></div>)}
          </div>
          <p className="font-sans text-[10px] text-outline">{kpis.disclaimer} Average handling estimate: {kpis.estimated_average_handling_duration_minutes} minutes.</p>
        </div>
      )}
    </div>
  );
}
