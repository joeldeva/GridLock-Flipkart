import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Copy, Database, Info, Terminal, X } from 'lucide-react';

import Header from './components/Header';
import Sidebar from './components/Sidebar';
import FooterFeed from './components/FooterFeed';
import NetworkOverview from './components/NetworkOverview';
import LiveMap from './components/LiveMap';
import Simulator from './components/Simulator';
import HotspotAnalytics from './components/HotspotAnalytics';
import ResponsePlan from './components/ResponsePlan';
import { getEvents, getHotspots, getKpis, getMonitoringSummary, getSummary } from './services/api';
import type {
  Corridor,
  DashboardSummary,
  EventRecord,
  EventsResponse,
  HotspotItem,
  HotspotsResponse,
  MonitoringSummary,
  OperationalKpis,
  PageId,
  PredictionResult,
} from './types';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [eventsResponse, setEventsResponse] = useState<EventsResponse | null>(null);
  const [eventLimit, setEventLimit] = useState(500);
  const [eventSeverity, setEventSeverity] = useState('');
  const [eventType, setEventType] = useState('');
  const [hotspots, setHotspots] = useState<HotspotsResponse | null>(null);
  const [kpis, setKpis] = useState<OperationalKpis | null>(null);
  const [monitoring, setMonitoring] = useState<MonitoringSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [lastPrediction, setLastPrediction] = useState<PredictionResult | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'warn' } | null>(null);

  const triggerToast = useCallback((message: string, type: 'success' | 'info' | 'warn' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setDataError(null);
    try {
      const [summaryData, eventData, hotspotData, kpiData, monitoringData] = await Promise.all([
        getSummary(),
        getEvents({
          limit: eventLimit,
          severity: eventSeverity || undefined,
          eventType: eventType || undefined,
          validCoordinatesOnly: true,
        }),
        getHotspots(),
        getKpis(),
        getMonitoringSummary(),
      ]) as [DashboardSummary, EventsResponse, HotspotsResponse, OperationalKpis, MonitoringSummary];
      setSummary(summaryData);
      setEvents(eventData.events);
      setEventsResponse(eventData);
      setHotspots(hotspotData);
      setKpis(kpiData);
      setMonitoring(monitoringData);
      const timestamp = new Date().toLocaleTimeString();
      setLogs((current) => [
        ...current.slice(-30),
        `[${timestamp}] [SUCCESS] [API] Loaded ${summaryData.total_events.toLocaleString()} cleaned Bengaluru events.`,
        `[${timestamp}] [INFO] [MAP] Mounted ${eventData.returned_count.toLocaleString()} map records (${eventData.demo_event_count.toLocaleString()} local demo).`,
        `[${timestamp}] [INFO] [ANALYTICS] Hotspot aggregates synchronized.`,
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load backend data.';
      setDataError(message);
      setLogs((current) => [...current.slice(-30), `[${new Date().toLocaleTimeString()}] [WARN] [API] ${message}`]);
    } finally {
      setLoading(false);
    }
  }, [eventLimit, eventSeverity, eventType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const corridors = useMemo<Corridor[]>(() => {
    const items = hotspots?.top_corridors ?? [];
    const maximum = items[0]?.event_count || 1;
    return items.map((item, index) => {
      const ratio = item.event_count / maximum;
      const status: Corridor['status'] = ratio >= 0.75
        ? 'Severely Congested'
        : ratio >= 0.4
          ? 'Degraded'
          : ratio >= 0.15
            ? 'Monitoring'
            : 'Stable';
      return {
        id: `COR-${String(index + 1).padStart(2, '0')}`,
        name: item.name,
        delay: `${item.event_count.toLocaleString()} events`,
        status,
        metric: 'Historical event volume',
      };
    });
  }, [hotspots]);

  const filteredCorridors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return corridors;
    return corridors.filter((corridor) =>
      [corridor.id, corridor.name, corridor.status].some((value) => value.toLowerCase().includes(query)),
    );
  }, [corridors, searchQuery]);

  const handleRefresh = async () => {
    setShowDeployModal(true);
    await loadData();
    setShowDeployModal(false);
    triggerToast('Backend data synchronized successfully.', 'success');
  };

  const exportHotspots = () => {
    if (!hotspots) return;
    const rows = ['category,name,event_count'];
    (Object.entries(hotspots) as [string, HotspotItem[]][]).forEach(([category, items]) => {
      items.forEach((item) => rows.push(`${category},"${item.name.replaceAll('"', '""')}",${item.event_count}`));
    });
    const url = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'astraflow-hotspots.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    triggerToast('Hotspot analytics exported as CSV.', 'success');
  };

  return (
    <div className="min-h-screen bg-background text-on-surface font-sans flex flex-col pt-16 pb-12">
      <Header
        activePage={activePage}
        setActivePage={setActivePage}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onDeploy={() => void handleRefresh()}
      />

      <div className="flex flex-1">
        <Sidebar
          activePage={activePage}
          setActivePage={setActivePage}
          onNewSimulation={() => setActivePage('simulator')}
          onShowLogs={() => setShowLogsModal(true)}
        />

        <main className="flex-1 ml-64 p-8 overflow-y-auto">
          <div className="max-w-[1600px] mx-auto min-h-[calc(100vh-14rem)]">
            {activePage === 'overview' && (
              <NetworkOverview
                summary={summary}
                events={events}
                corridors={filteredCorridors}
                monitoring={monitoring}
                loading={loading}
                error={dataError}
                onRetry={() => void loadData()}
                onSelectCorridor={(id) => {
                  triggerToast(`Selected ${id}. Opening the live event map.`, 'info');
                  setActivePage('live-map');
                }}
                onNavigateToLiveMap={() => setActivePage('live-map')}
                onNavigateToSimulator={() => setActivePage('simulator')}
              />
            )}
            {activePage === 'live-map' && (
              <LiveMap
                events={events}
                metadata={eventsResponse}
                limit={eventLimit}
                severity={eventSeverity}
                eventType={eventType}
                onLimitChange={setEventLimit}
                onSeverityChange={setEventSeverity}
                onEventTypeChange={setEventType}
                loading={loading}
                error={dataError}
                onRetry={() => void loadData()}
                onDispatchTeam={(title) => triggerToast(`Response team dispatched for ${title}.`, 'success')}
              />
            )}
            {activePage === 'simulator' && (
              <Simulator
                events={events}
                onDemoEventSaved={async () => {
                  await loadData();
                  triggerToast('Demo event saved to dashboard.', 'success');
                }}
                onPrediction={(prediction) => {
                  setLastPrediction(prediction);
                  triggerToast(`Operational risk prediction completed with score ${prediction.risk_score} / 100.`, 'success');
                }}
                onExecuteAction={(action) => triggerToast(`Action acknowledged: ${action}`, 'success')}
              />
            )}
            {activePage === 'hotspot-analytics' && (
              <HotspotAnalytics
                hotspots={hotspots}
                kpis={kpis}
                loading={loading}
                error={dataError}
                onRetry={() => void loadData()}
                onExport={exportHotspots}
              />
            )}
            {activePage === 'response-plan' && (
              <ResponsePlan
                prediction={lastPrediction}
                onOpenSimulator={() => setActivePage('simulator')}
              />
            )}
          </div>
        </main>
      </div>

      <FooterFeed events={events} totalEvents={summary?.total_events ?? 0} />

      {showLogsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 backdrop-blur-xs select-none">
          <div className="bg-[#1e1e1e] text-[#d4d4d4] border border-outline-variant/30 rounded-lg shadow-2xl w-full max-w-2xl max-h-[500px] flex flex-col overflow-hidden">
            <div className="bg-[#2d2d2d] px-4 py-3 flex items-center justify-between border-b border-[#3c3c3c]">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-primary-container" />
                <span className="font-mono text-xs font-bold">AstraFlow Backend Activity</span>
              </div>
              <button onClick={() => setShowLogsModal(false)} className="text-outline-variant hover:text-white">
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <div className="flex-1 p-4 overflow-y-auto font-mono text-xs space-y-1.5 min-h-64 select-text">
              {logs.length ? logs.map((log, index) => (
                <div key={`${log}-${index}`} className={log.includes('[WARN]') ? 'text-tertiary-fixed-dim' : log.includes('[SUCCESS]') ? 'text-[#4edb72]' : 'text-gray-300'}>
                  {log}
                </div>
              )) : <div className="text-gray-400">Waiting for backend activity...</div>}
            </div>
            <div className="bg-[#252526] px-4 py-2 flex items-center justify-between border-t border-[#3c3c3c]">
              <button onClick={() => navigator.clipboard.writeText(logs.join('\n'))} className="text-gray-400 hover:text-white text-[10px] font-mono flex items-center gap-1">
                <Copy className="w-3.5 h-3.5" /> Copy Feed
              </button>
              <button onClick={() => setLogs([])} className="text-error/80 hover:text-error text-[10px] font-mono font-bold">Clear Buffer</button>
            </div>
          </div>
        </div>
      )}

      {showDeployModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 backdrop-blur-xs select-none">
          <div className="bg-surface-container-lowest rounded-md p-6 border border-outline-variant shadow-2xl w-full max-w-sm flex flex-col gap-4 text-center">
            <div className="mx-auto w-12 h-12 bg-primary-container/10 border border-primary-container/20 rounded-full flex items-center justify-center">
              <Database className="w-6 h-6 text-primary animate-pulse" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-sm">Synchronizing Backend Data</h3>
              <p className="font-sans text-[11px] text-outline mt-1">Refreshing events, summaries, and hotspot aggregates...</p>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-16 right-4 z-50 max-w-md bg-on-surface text-surface-container-lowest px-4 py-3 rounded-lg shadow-xl border border-outline/20 flex gap-2.5 items-start select-none">
          {toast.type === 'success' ? <CheckCircle className="w-4.5 h-4.5 text-primary-container shrink-0" /> : toast.type === 'warn' ? <AlertCircle className="w-4.5 h-4.5 text-error shrink-0" /> : <Info className="w-4.5 h-4.5 text-primary-container shrink-0" />}
          <div className="flex-1 font-sans text-xs font-semibold">{toast.message}</div>
          <button onClick={() => setToast(null)}><X className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}
