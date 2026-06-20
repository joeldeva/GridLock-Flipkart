import { AlertTriangle, CheckCircle2, HardHat, Info } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import type { EventRecord } from '../types';

interface FooterFeedProps {
  events: EventRecord[];
  totalEvents: number;
}

export default function FooterFeed({ events, totalEvents }: FooterFeedProps) {
  const [index, setIndex] = useState(0);
  const feed = useMemo(() => events.slice(0, 20), [events]);

  useEffect(() => {
    if (!feed.length) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % feed.length), 6000);
    return () => window.clearInterval(timer);
  }, [feed.length]);

  const event = feed[index];
  const Icon = event?.requires_road_closure ? AlertTriangle : event?.event_type === 'planned' ? HardHat : event?.severity_label === 'Low' ? CheckCircle2 : Info;
  const time = event ? new Date(event.start_datetime).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '--:--';
  const message = event
    ? `${event.source === 'demo_simulator' ? '[Demo Event] ' : ''}${event.event_cause.replaceAll('_', ' ')} at ${event.corridor} - ${event.severity_label} severity - ${event.police_station}`
    : 'Waiting for the AstraFlow backend event feed.';

  return (
    <div className="fixed bottom-0 left-0 right-0 h-12 bg-surface-container-lowest border-t border-outline-variant p-2 px-6 flex items-center gap-4 z-40 shadow-[0_-4px_12px_rgba(0,0,0,0.03)] select-none">
      <div className="flex items-center gap-2 bg-error-container text-on-error-container px-2.5 py-1 rounded-sm font-mono text-[10px] font-bold shrink-0"><span className="w-1.5 h-1.5 rounded-full bg-error animate-pulse" /> EVENT FEED</div>
      <div className="flex-1 overflow-hidden relative h-full flex items-center">
        <div className="flex gap-4 items-center font-mono text-[11px] text-on-surface-variant transition-all duration-500">
          <span className="flex items-center gap-2"><Icon className={`w-4 h-4 ${event?.requires_road_closure ? 'text-error' : 'text-primary'}`} /><span className="font-bold text-on-surface">[{time}]</span><span className="capitalize truncate">{message}</span></span>
        </div>
      </div>
      <div className="items-center gap-2 font-mono text-[10px] text-outline border-l border-outline-variant pl-4 shrink-0 hidden sm:flex"><span>Total Events: {totalEvents.toLocaleString()}</span><span className="h-2 w-2 rounded-full bg-primary-container animate-pulse" /></div>
    </div>
  );
}
