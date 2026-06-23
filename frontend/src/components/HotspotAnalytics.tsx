import { useEffect, useState } from 'react';
import { Activity, Download, LoaderCircle, MapPinned, Network, Search, TrendingUp, Waves } from 'lucide-react';

import AsyncPanel from './AsyncPanel';
import { getEventMemory, getKnowledgeGraphSummary } from '../services/api';
import type { EventMemory, HotspotItem, HotspotsResponse, KnowledgeGraphSummary, OperationalKpis } from '../types';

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
  const [graphSummary, setGraphSummary] = useState<KnowledgeGraphSummary | null>(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [memoryCause, setMemoryCause] = useState('');
  const [memoryCorridor, setMemoryCorridor] = useState('');
  const [eventMemory, setEventMemory] = useState<EventMemory | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setGraphLoading(true);
    setGraphError(null);
    getKnowledgeGraphSummary()
      .then((payload) => {
        if (!active) return;
        setGraphSummary(payload as KnowledgeGraphSummary);
      })
      .catch((requestError) => {
        if (!active) return;
        setGraphError(requestError instanceof Error ? requestError.message : 'Unable to load event memory graph.');
      })
      .finally(() => {
        if (active) setGraphLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const lookupEventMemory = async (cause = memoryCause, corridor = memoryCorridor) => {
    setMemoryLoading(true);
    setMemoryError(null);
    try {
      setEventMemory(await getEventMemory(cause, corridor) as EventMemory);
    } catch (requestError) {
      setMemoryError(requestError instanceof Error ? requestError.message : 'Unable to load event memory.');
    } finally {
      setMemoryLoading(false);
    }
  };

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

      <div className="glass-panel rounded-sm overflow-hidden text-left">
        <div className="p-4 border-b border-outline-variant bg-surface flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-sans text-xs font-bold text-on-surface uppercase tracking-wider flex items-center gap-2"><Network className="w-4 h-4 text-primary" /> Event Memory Graph</h3>
            <p className="font-sans text-[11px] text-on-surface-variant mt-1">Knowledge graph-style event memory built from historical records.</p>
          </div>
          {graphLoading && <span className="font-mono text-[9px] text-outline flex items-center gap-1"><LoaderCircle className="w-3 h-3 animate-spin" /> LOADING</span>}
        </div>

        {graphError && <p className="p-4 text-xs text-error bg-error-container/40">{graphError}</p>}
        {graphSummary && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {[
                ['Top Event Causes', graphSummary.nodes.event_causes],
                ['Top Corridors', graphSummary.nodes.corridors],
                ['Top Police Stations', graphSummary.nodes.police_stations],
              ].map(([title, items]) => (
                <div key={title as string} className="bg-surface border border-outline-variant rounded-sm p-3">
                  <div className="font-mono text-[9px] text-outline uppercase font-bold mb-2">{title as string}</div>
                  <div className="space-y-1">
                    {(items as Array<{ name: string; count: number }>).slice(0, 5).map((item) => (
                      <div key={item.name} className="flex justify-between gap-3 font-sans text-[10px]">
                        <span className="truncate text-on-surface">{item.name.replaceAll('_', ' ')}</span>
                        <span className="font-mono text-outline font-bold">{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="font-mono text-[9px] text-outline uppercase font-bold mb-2">Key Relationships</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {graphSummary.relationships.slice(0, 9).map((relationship) => (
                  <div key={`${relationship.source}-${relationship.relation}-${relationship.target}`} className="bg-surface border border-outline-variant rounded-sm p-3">
                    <div className="font-sans text-[11px] font-bold text-on-surface truncate">{relationship.source.replaceAll('_', ' ')} → {relationship.target}</div>
                    <div className="font-mono text-[9px] text-outline mt-1">{relationship.relation.replaceAll('_', ' ')} · {relationship.count.toLocaleString()} events</div>
                  </div>
                ))}
              </div>
              <p className="font-sans text-[11px] text-on-surface-variant mt-3">{graphSummary.insight}</p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3">
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Event Cause
                  <select value={memoryCause} onChange={(event) => setMemoryCause(event.target.value)} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case">
                    <option value="">All causes</option>
                    {hotspots.top_event_causes.map((cause) => <option key={cause.name} value={cause.name}>{cause.name.replaceAll('_', ' ')}</option>)}
                  </select>
                </label>
                <label className="font-sans text-[10px] font-bold text-outline uppercase">Corridor
                  <select value={memoryCorridor} onChange={(event) => setMemoryCorridor(event.target.value)} className="mt-1.5 w-full bg-white border border-outline-variant rounded-sm px-3 py-2 text-xs text-on-surface normal-case">
                    <option value="">All corridors</option>
                    {hotspots.top_corridors.map((corridor) => <option key={corridor.name} value={corridor.name}>{corridor.name}</option>)}
                  </select>
                </label>
                <button onClick={() => void lookupEventMemory()} disabled={memoryLoading} className="self-end px-4 py-2 bg-primary text-on-primary rounded-sm text-xs font-bold flex items-center gap-2 disabled:opacity-50">
                  {memoryLoading ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  Lookup
                </button>
              </div>
              {memoryError && <p className="mt-3 text-xs text-error">{memoryError}</p>}
              {eventMemory && (
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 mt-4">
                  {[
                    ['Historical count', eventMemory.historical_count.toLocaleString()],
                    ['Closure rate', `${Math.round(eventMemory.closure_rate * 100)}%`],
                    ['Avg risk score', eventMemory.average_risk_score.toFixed(1)],
                    ['Common severity', eventMemory.common_severity ?? 'None'],
                    ['Top station', eventMemory.top_police_stations[0]?.name ?? 'None'],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-white border border-outline-variant rounded-sm p-3">
                      <div className="font-mono text-[8px] text-outline uppercase font-bold">{label}</div>
                      <div className="font-sans text-xs font-bold text-on-surface mt-1 truncate">{value}</div>
                    </div>
                  ))}
                  <p className="col-span-2 lg:col-span-5 font-sans text-[11px] text-on-surface-variant">{eventMemory.recommended_note}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
