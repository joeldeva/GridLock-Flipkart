/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  LayoutDashboard, 
  Map, 
  SlidersHorizontal, 
  BarChart3, 
  ShieldAlert, 
  Plus, 
  HelpCircle, 
  Terminal 
} from 'lucide-react';
import { PageId } from '../types';

interface SidebarProps {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  onNewSimulation: () => void;
  onShowLogs: () => void;
}

export default function Sidebar({
  activePage,
  setActivePage,
  onNewSimulation,
  onShowLogs
}: SidebarProps) {
  const navItems = [
    { id: 'overview', name: 'Overview', icon: LayoutDashboard },
    { id: 'live-map', name: 'Live Map', icon: Map },
    { id: 'simulator', name: 'Simulator', icon: SlidersHorizontal },
    { id: 'hotspot-analytics', name: 'Hotspot Analytics', icon: BarChart3 },
    { id: 'response-plan', name: 'Response Plan', icon: ShieldAlert }
  ] as const;

  return (
    <nav className="fixed left-0 top-16 h-[calc(100vh-4rem)] w-64 z-40 bg-surface-container-lowest border-r border-outline-variant shadow-sm flex flex-col pt-6 pb-4">
      {/* Dynamic Command Center Branding inside layout */}
      <div className="px-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-sm bg-primary-container/20 flex items-center justify-center border border-primary-container/30">
            <img 
              alt="AstraFlow Logo" 
              className="w-8 h-8 rounded-sm object-cover" 
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuBNviD0j2DV95Fre5zui5ch9eJ3qZqbA4h2bzEW2Yi0Lwzf5yAKjaEKuV-uDgYXphQMhYtTABKSZww8c836hYYAD0cDkSt6Z2iUM5JMR2zUEl1jknXqkSrV6Dm39Ie2R2OsLN3bTOWLO3ceMHYW11_YRQxDffs4Tn8ZPvm9DFBPWO2B-RJgIj6xdyOnnOmWQaPpH-hrX1VqLm4hIbdXmlLh0pBpzEdV880nEYeMAqgmJTUhI6XiD7Xqpw72CfDkZgaqCNjkfYp5TfI"
            />
          </div>
          <div>
            <h2 className="font-display font-bold text-sm text-primary leading-tight">Command Center</h2>
            <span className="font-sans text-[11px] text-outline uppercase tracking-wider">V2.4 Active</span>
          </div>
        </div>

        {/* New Simulation Action */}
        <button 
          onClick={onNewSimulation}
          className="w-full mt-2 bg-surface-container border border-outline-variant text-primary font-sans font-semibold text-xs py-2 px-4 rounded-sm hover:bg-primary-container/10 transition-all flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4 text-primary" />
          New Simulation
        </button>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-sm text-xs font-semibold tracking-wide transition-all ${
                isActive 
                  ? 'bg-primary-container/15 text-primary border-r-4 border-primary font-bold shadow-[inset_-3px_0_12px_rgba(0,209,255,0.05)]' 
                  : 'text-on-surface-variant hover:text-primary hover:bg-secondary-container/20'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-primary' : 'text-on-surface-variant'}`} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </div>

      {/* Footer support sections inside drawer */}
      <div className="border-t border-outline-variant pt-4 px-2 space-y-1 select-none">
        <a 
          href="#support" 
          onClick={(e) => { e.preventDefault(); alert("AstraFlow Command Center Support Center is active! Ready to route emergency request lines."); }}
          className="flex items-center gap-3 px-4 py-2 rounded text-xs font-semibold text-on-surface-variant hover:text-primary hover:bg-secondary-container/25 transition-all"
        >
          <HelpCircle className="w-4.5 h-4.5" />
          <span>Support</span>
        </a>
        <button 
          onClick={onShowLogs}
          className="w-full flex items-center gap-3 px-4 py-2 rounded text-xs font-semibold text-on-surface-variant hover:text-primary hover:bg-secondary-container/25 transition-all text-left"
        >
          <Terminal className="w-4.5 h-4.5" />
          <span>Logs</span>
        </button>
      </div>
    </nav>
  );
}
