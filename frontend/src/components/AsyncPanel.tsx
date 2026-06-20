import { AlertCircle, LoaderCircle, RefreshCw } from 'lucide-react';

interface AsyncPanelProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  label: string;
}

export default function AsyncPanel({ loading, error, onRetry, label }: AsyncPanelProps) {
  if (loading) {
    return (
      <div className="glass-panel rounded-sm p-10 min-h-52 flex flex-col items-center justify-center text-center">
        <LoaderCircle className="w-7 h-7 text-primary animate-spin mb-3" />
        <p className="font-sans text-sm font-semibold text-on-surface">Loading {label}...</p>
        <p className="font-mono text-[10px] text-outline mt-1">Synchronizing with AstraFlow FastAPI</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-panel rounded-sm p-10 min-h-52 flex flex-col items-center justify-center text-center border-t-2 border-t-error">
        <AlertCircle className="w-7 h-7 text-error mb-3" />
        <p className="font-sans text-sm font-semibold text-on-surface">Unable to load {label}</p>
        <p className="font-mono text-[10px] text-outline mt-1 max-w-xl">{error}</p>
        <button onClick={onRetry} className="mt-4 px-3 py-2 bg-primary text-on-primary rounded-sm text-xs font-bold flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    );
  }

  return null;
}
