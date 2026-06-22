import { useEffect, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import {
  Activity,
  Clock,
  Info,
  Layers,
  MapPin,
  Send,
  ShieldAlert,
} from 'lucide-react';

import AsyncPanel from './AsyncPanel';
import type { EventRecord, EventsResponse } from '../types';

interface LiveMapProps {
  events: EventRecord[];
  metadata: EventsResponse | null;
  limit: number;
  severity: string;
  eventType: string;
  onLimitChange: (limit: number) => void;
  onSeverityChange: (severity: string) => void;
  onEventTypeChange: (eventType: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onDispatchTeam: (incidentTitle: string) => void;
}

const titleCase = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

interface MapViewportProps {
  events: EventRecord[];
  activeEvent: EventRecord;
}

function MapViewport({ events, activeEvent }: MapViewportProps) {
  const map = useMap();

  useEffect(() => {
    const bounds = events.map((event) => [event.latitude, event.longitude] as [number, number]);
    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
      return;
    }
    map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
  }, [events, map]);

  useEffect(() => {
    map.panTo([activeEvent.latitude, activeEvent.longitude], { animate: true });
  }, [activeEvent, map]);

  return null;
}

export default function LiveMap({
  events,
  metadata,
  limit,
  severity,
  eventType,
  onLimitChange,
  onSeverityChange,
  onEventTypeChange,
  loading,
  error,
  onRetry,
  onDispatchTeam,
}: LiveMapProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [mapLayer, setMapLayer] = useState<'Event Severity' | 'Road Closures'>('Event Severity');
  const [isDispatched, setIsDispatched] = useState(false);

  const mapEvents = events;
  const demoEventCount = mapEvents.filter((event) => event.source === 'demo_simulator').length;
  const historicalEventCount = mapEvents.length - demoEventCount;

  useEffect(() => {
    if (mapEvents.length && !mapEvents.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(mapEvents[0].id);
    }
  }, [mapEvents, selectedEventId]);

  const activeEvent = mapEvents.find((event) => event.id === selectedEventId) ?? mapEvents[0];

  if (loading || error) {
    return <AsyncPanel loading={loading} error={error} onRetry={onRetry} label="event map" />;
  }
  if (!activeEvent) {
    return <AsyncPanel loading={false} error="No valid event coordinates found for the selected filters." onRetry={onRetry} label="event map" />;
  }

  const handleDispatch = () => {
    setIsDispatched(true);
    onDispatchTeam(titleCase(activeEvent.event_cause));
    window.setTimeout(() => setIsDispatched(false), 3500);
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-10rem)] border border-outline-variant bg-surface overflow-hidden relative select-none">
      <div className="flex-1 relative bg-surface-container-low overflow-hidden h-96 lg:h-full">
        <MapContainer
          center={[12.9716, 77.5946]}
          zoom={11}
          preferCanvas
          className="absolute inset-0 z-0 h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewport events={mapEvents} activeEvent={activeEvent} />
          {mapEvents.map((event) => {
            const selected = event.id === activeEvent.id;
            const isDemo = event.source === 'demo_simulator';
            const isCritical = mapLayer === 'Road Closures'
              ? event.requires_road_closure
              : event.severity_label === 'High';
            const color = isDemo
              ? '#00677a'
              : isCritical
                ? '#ba1a1a'
                : event.severity_label === 'Medium'
                  ? '#e98200'
                  : '#00677a';

            return (
              <CircleMarker
                key={event.id}
                center={[event.latitude, event.longitude]}
                radius={selected ? 9 : isCritical ? 6 : 5}
                pathOptions={{
                  color: selected ? '#ffffff' : color,
                  fillColor: color,
                  fillOpacity: selected ? 1 : 0.82,
                  opacity: 1,
                  weight: selected ? 3 : 1,
                }}
                eventHandlers={{ click: () => setSelectedEventId(event.id) }}
              >
                <Tooltip direction="top" offset={[0, -7]} opacity={0.96}>
                  <div className="font-sans text-xs">
                    <strong>{isDemo ? 'Demo Event - ' : ''}{titleCase(event.event_cause)}</strong>
                    <br />{event.corridor}
                  </div>
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>

        <div className="absolute top-4 left-14 right-4 z-[1000] flex flex-wrap gap-2 pointer-events-none">
          <div className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <Layers className="w-3.5 h-3.5 text-primary" />
            <select value={mapLayer} onChange={(event) => setMapLayer(event.target.value as typeof mapLayer)} className="pointer-events-auto bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="Event Severity">Event Severity</option>
              <option value="Road Closures">Road Closures</option>
            </select>
          </div>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Events</span>
            <select value={limit} onChange={(event) => onLimitChange(Number(event.target.value))} className="pointer-events-auto bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              {[100, 500, 1000, 2000].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Severity</span>
            <select value={severity} onChange={(event) => onSeverityChange(event.target.value)} className="pointer-events-auto bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="">All</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Type</span>
            <select value={eventType} onChange={(event) => onEventTypeChange(event.target.value)} className="pointer-events-auto bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="">All</option>
              <option value="Planned">Planned</option>
              <option value="Unplanned">Unplanned</option>
            </select>
          </label>
        </div>

        <div className="absolute bottom-6 left-4 z-[1000] bg-surface-container-lowest/90 backdrop-blur-xs p-3 rounded-sm border border-outline-variant max-w-xs text-[11px] text-on-surface-variant font-medium font-mono pointer-events-none">
          <span className="font-bold text-primary block mb-1">EVENT MAP</span>
          <span className="block">Showing {historicalEventCount.toLocaleString()} of {(metadata?.total_available ?? historicalEventCount).toLocaleString()} historical events.</span>
          {demoEventCount > 0 && <span className="block mt-1 text-primary font-bold">{demoEventCount.toLocaleString()} local Demo Event{demoEventCount === 1 ? '' : 's'} also shown.</span>}
          <span className="block mt-1">Filters: severity = {severity || 'All'}, event type = {eventType || 'All'}</span>
          <span className="block mt-1">Select any marker for event details.</span>
        </div>
      </div>

      <aside className="w-full lg:w-[380px] bg-surface-container-lowest border-t lg:border-t-0 lg:border-l border-outline-variant flex flex-col shrink-0 relative overflow-y-auto">
        <div className={`absolute top-0 left-0 w-full h-[3px] ${activeEvent.severity_label === 'High' ? 'bg-error' : activeEvent.severity_label === 'Medium' ? 'bg-tertiary-container' : 'bg-primary-container'}`} />
        <div className="p-6 border-b border-outline-variant/60 mt-1">
          <div className="flex items-start justify-between mb-3 text-[10px]">
            <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-sm border font-bold uppercase tracking-wider ${activeEvent.severity_label === 'High' ? 'text-error bg-error-container/30 border-error/20' : 'text-tertiary bg-tertiary-fixed border-tertiary/20'}`}>
              <ShieldAlert className="w-3 h-3" /> {activeEvent.severity_label} Severity
            </div>
            <div className="flex items-center gap-2">
              {activeEvent.source === 'demo_simulator' && <span className="font-sans text-[9px] text-primary bg-primary-container/15 border border-primary/20 px-2 py-0.5 rounded-sm font-bold uppercase">Demo Event</span>}
              <span className="font-mono text-outline font-bold">ID: {activeEvent.id}</span>
            </div>
          </div>
          <h1 className="font-display text-xl font-bold text-on-surface leading-tight">{titleCase(activeEvent.event_cause)}</h1>
          <p className="font-sans text-xs text-on-surface-variant mt-1.5 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-primary shrink-0" /> {activeEvent.corridor} - {activeEvent.police_station}
          </p>
          <select value={selectedEventId} onChange={(event) => setSelectedEventId(event.target.value)} className="mt-4 w-full bg-surface border border-outline-variant rounded-sm px-3 py-2 font-mono text-[10px] outline-none">
            {mapEvents.map((event) => <option key={event.id} value={event.id}>{event.source === 'demo_simulator' ? '[Demo] ' : ''}{event.id} - {titleCase(event.event_cause)}</option>)}
          </select>
        </div>

        <div className="p-6 flex-1 flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-3 pb-2">
            <div className="bg-surface p-3.5 rounded-sm border border-outline-variant shadow-sm relative overflow-hidden">
              <div className="absolute left-[3px] top-0 h-full w-[2px] bg-tertiary-container" />
              <span className="font-sans text-[10px] text-on-surface-variant uppercase tracking-wider block font-bold mb-1">Recorded Closure</span>
              <span className={`font-sans text-2xl font-bold leading-none ${activeEvent.requires_road_closure ? 'text-error' : 'text-on-surface'}`}>{activeEvent.requires_road_closure === null ? 'N/A' : activeEvent.requires_road_closure ? 'YES' : 'NO'}</span>
            </div>
            <div className="bg-surface p-3.5 rounded-sm border border-outline-variant shadow-sm relative overflow-hidden">
              <div className="absolute left-[3px] top-0 h-full w-[2px] bg-primary" />
              <span className="font-sans text-[10px] text-on-surface-variant uppercase tracking-wider block font-bold mb-1">Risk Score</span>
              <span className="font-sans text-xl font-bold text-on-surface leading-none">{activeEvent.risk_score} / 100</span>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-sans text-[11px] text-on-surface font-bold uppercase tracking-wider border-b border-outline-variant pb-1.5">Event Context</h3>
            {[
              { icon: Activity, label: 'Event Type', value: titleCase(activeEvent.event_type) },
              { icon: ShieldAlert, label: 'Priority', value: activeEvent.priority },
              { icon: Info, label: 'Police Station', value: activeEvent.police_station },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center justify-between p-2.5 rounded-sm bg-surface border border-outline-variant/50">
                  <div className="flex items-center gap-2.5"><Icon className="w-4 h-4 text-on-surface-variant" /><span className="font-mono text-xs font-semibold">{item.label}</span></div>
                  <span className="font-sans text-[10px] font-bold px-2 py-0.5 rounded-sm bg-primary-container/15 text-primary max-w-32 truncate">{item.value}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 p-3.5 rounded-sm bg-surface border border-outline-variant flex items-center gap-3">
            <Clock className="w-4 h-4 text-primary" />
            <div>
              <div className="font-sans text-[10px] text-outline uppercase font-bold">Event Start (IST)</div>
              <div className="font-mono text-xs font-bold text-on-surface mt-0.5">{new Date(activeEvent.start_datetime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</div>
            </div>
          </div>
        </div>

        <div className="p-4 bg-surface-container-low border-t border-outline-variant mt-auto">
          <button disabled={isDispatched} onClick={handleDispatch} className={`w-full font-display font-bold text-xs py-3.5 rounded-md transition-all shadow-md flex justify-center items-center gap-2 ${isDispatched ? 'bg-primary-container text-on-primary-container cursor-not-allowed' : 'bg-primary text-on-primary'}`}>
            <Send className="w-4 h-4" /> {isDispatched ? 'DISPATCHED SUCCESS' : 'Dispatch Response Team'}
          </button>
        </div>
      </aside>
    </div>
  );
}
