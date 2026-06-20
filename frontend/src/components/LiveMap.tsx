import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Info,
  Layers,
  MapPin,
  Send,
  ShieldAlert,
  TrafficCone,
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
  const bounds = useMemo(() => {
    const latitudes = mapEvents.map((event) => event.latitude);
    const longitudes = mapEvents.map((event) => event.longitude);
    return {
      minLat: Math.min(...latitudes, 12.7),
      maxLat: Math.max(...latitudes, 13.2),
      minLng: Math.min(...longitudes, 77.3),
      maxLng: Math.max(...longitudes, 77.9),
    };
  }, [mapEvents]);

  if (loading || error) {
    return <AsyncPanel loading={loading} error={error} onRetry={onRetry} label="event map" />;
  }
  if (!activeEvent) {
    return <AsyncPanel loading={false} error="No valid event coordinates found for the selected filters." onRetry={onRetry} label="event map" />;
  }

  const markerPosition = (event: EventRecord) => {
    const latRange = Math.max(bounds.maxLat - bounds.minLat, 0.001);
    const lngRange = Math.max(bounds.maxLng - bounds.minLng, 0.001);
    return {
      top: `${10 + (1 - (event.latitude - bounds.minLat) / latRange) * 76}%`,
      left: `${10 + ((event.longitude - bounds.minLng) / lngRange) * 78}%`,
    };
  };

  const handleDispatch = () => {
    setIsDispatched(true);
    onDispatchTeam(titleCase(activeEvent.event_cause));
    window.setTimeout(() => setIsDispatched(false), 3500);
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-10rem)] border border-outline-variant bg-surface overflow-hidden relative select-none">
      <div className="flex-1 relative bg-surface-container-low overflow-hidden h-96 lg:h-full">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-90 transition-all duration-300 transform scale-102"
          style={{
            backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuCHD0zMhsrm9p6mGlgqnQvcHHtzmWqjdGzsLoEm2R7JFjGXSj5dA3VU0XfpsBkpY1dk8wEDj3HzV4FT4UYWpJL84b0cr9bhZcG3b-l2AwWrVtzW-Ad0ihFXSfg8tTrDc3vTsf924r8EdGWlCCKWjIufibNv7Xp0sdlW2xg1sj8n74NikS0Z85tpZmieJnU55_CgAehIrmIgwex4w_5jYk27L_38CiiKU0-wf31_WeD8ADzyNl7mXkR0DB5uZfDUk5DNWDj2Afv7y0E')",
            filter: mapLayer === 'Road Closures' ? 'hue-rotate(315deg) saturate(1.2)' : 'none',
          }}
        />

        <div className="absolute top-4 left-4 right-4 z-30 flex flex-wrap gap-2">
          <div className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <Layers className="w-3.5 h-3.5 text-primary" />
            <select value={mapLayer} onChange={(event) => setMapLayer(event.target.value as typeof mapLayer)} className="bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="Event Severity">Event Severity</option>
              <option value="Road Closures">Road Closures</option>
            </select>
          </div>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Events</span>
            <select value={limit} onChange={(event) => onLimitChange(Number(event.target.value))} className="bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              {[100, 500, 1000, 2000].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Severity</span>
            <select value={severity} onChange={(event) => onSeverityChange(event.target.value)} className="bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="">All</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </label>
          <label className="glass-panel px-3 py-1.5 rounded-sm flex items-center gap-2 text-xs font-semibold shadow-md">
            <span className="text-[9px] uppercase tracking-wider text-on-surface-variant">Type</span>
            <select value={eventType} onChange={(event) => onEventTypeChange(event.target.value)} className="bg-transparent border-none text-xs font-sans text-on-surface outline-none font-bold">
              <option value="">All</option>
              <option value="Planned">Planned</option>
              <option value="Unplanned">Unplanned</option>
            </select>
          </label>
        </div>

        {mapEvents.map((event) => {
          const selected = event.id === activeEvent.id;
          const isDemo = event.source === 'demo_simulator';
          const isCritical = mapLayer === 'Road Closures' ? event.requires_road_closure : event.severity_label === 'High';
          return (
            <button
              key={event.id}
              title={`${isDemo ? 'Demo Event - ' : ''}${titleCase(event.event_cause)} - ${event.corridor}`}
              onClick={() => setSelectedEventId(event.id)}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer group z-20"
              style={markerPosition(event)}
            >
              <span className="relative">
                {isCritical && selected && <span className="absolute inset-0 rounded-full bg-error animate-ping opacity-25 scale-150" />}
                <span className={`w-4.5 h-4.5 rounded-full border-2 shadow-sm flex items-center justify-center transition-transform ${selected ? 'scale-125' : 'group-hover:scale-110'} ${isDemo ? 'bg-primary-container border-on-primary-container' : isCritical ? 'bg-error border-white' : event.severity_label === 'Medium' ? 'bg-tertiary-container border-white' : 'bg-primary border-white'}`}>
                  {event.requires_road_closure ? <TrafficCone className="w-2.5 h-2.5 text-white" /> : <MapPin className="w-2.5 h-2.5 text-white" />}
                </span>
              </span>
              {selected && <span className="mt-1 glass-panel px-2.5 py-0.5 rounded-sm text-[9px] uppercase tracking-wider font-bold shadow-sm max-w-36 truncate">{isDemo ? 'Demo Event - ' : ''}{event.corridor}</span>}
            </button>
          );
        })}

        <div className="absolute bottom-4 left-4 bg-surface-container-lowest/85 backdrop-blur-xs p-3 rounded-sm border border-outline-variant max-w-xs text-[11px] text-on-surface-variant font-medium font-mono">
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
