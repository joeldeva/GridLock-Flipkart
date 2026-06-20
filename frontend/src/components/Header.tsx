/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Search, Radio, Bell, Settings, RefreshCw } from 'lucide-react';
import { PageId } from '../types';

interface HeaderProps {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onDeploy: () => void;
}

export default function Header({
  activePage,
  setActivePage,
  searchQuery,
  setSearchQuery,
  onDeploy
}: HeaderProps) {
  // Get subtitle or page descriptor
  const getPageInfo = () => {
    switch (activePage) {
      case 'simulator':
        return 'Simulation Engine';
      case 'live-map':
        return 'Incident Response';
      case 'hotspot-analytics':
        return 'Hotspot Analytics';
      default:
        return 'Telemetry System';
    }
  };

  // Profiles based on page context (as shown in HTML)
  const getProfileImage = () => {
    switch (activePage) {
      case 'simulator':
        return 'https://lh3.googleusercontent.com/aida-public/AB6AXuAd7oa6bGgpNiaJ_5wIs3jxs2VLZrft1HFG3jJwgK52aS_f7ZOeSRq0mYQ34egH5w8NrL42PW69PEKbx3GmW4vQi6zji10ICCg83KqRo-wmbD27sTik1yCFmDiXbPiRZO7_cCfJrmx2j2oQbxtOXCkhJ-uuJ2kfyP8TUOfZZVYflC5Ua2FM9kOReCJT_Uf_27n86dEK58AoHnTT21SfqNozxTBF9iNKzht0wg5pHBhIqoxQd-EAe7ynPc2fLn6mGMIBWw4NNKYcmZ4';
      case 'live-map':
        return 'https://lh3.googleusercontent.com/aida-public/AB6AXuDzCupkzenP4AjrK56YE05M7flOLepqE_7lh2_BVqbKDxy6D7Lw8qRQWkuo3BDAksZmMcBb-U52exXfQIMDjyr3hCQfLua3mSX_n1ZU8zRq2MDfWWHW3H8W6V7jrLdQeIaBwe1FIG57wAeKyQmjSKaBmgqxhiXrAfkRYtB3o-Qk9ZYLZAyHugBmFc6OdW1SP2jemkWopxReucoJpD1UWLnsLG0Xfc6REBPrRRwqqmfZXYqhyIlWB5XVBcY0jNLm1Rzj-4rGCWQF0t8';
      case 'hotspot-analytics':
        return 'https://lh3.googleusercontent.com/aida-public/AB6AXuCvWC5WlKhdgQRA62KCNY7vQTXplB3IKfyP5ICNLWNR6RQBBKe81ZON2MiMZMFTPVj9DmNs-L_kGRU3cQ9apiQyTWTnLVLy-3A_aJb6BpCFtD3lsUJ21V-Cra7PjtVl6gbxXnXVi7_WxZ8hS-5WgHORV7f4tcsMuGan49VBGYn_kbaCrWcO-t_Ey1WW5W2y-JG-J5k7j8H0PxL2nn9IP-YWWvcFdZ6S1LFiR3PLZs-lTvcNTi2BRlfsI12z4AhzLSMvRGeUxQ3V03c';
      default:
        // Clinical control operator
        return 'https://lh3.googleusercontent.com/aida-public/AB6AXuD3w1OTocT9hQQG0Y_fdgm8DMrmTK0Wk-QP3d-FdWWx1HVWe9mDDLZwoeIUjJ_-_saOCNByhYmm0pXBk4B7jT7Tf72ARegdkHg493oNvfDa7KAYO4aB_WZaZTlTU7ZFLJcrBGmXpDUimRJjIQn6Kj5li4NzFgC92YXsH08-QKpzM0H5SwAvabCz-EIeFz2nBbHGO0EgF3d34huIpGcB8wuxket_J6XaHzIg3BLhNAV7IwQRiII0atB4qaiV2Z3kUF2akyacU6GIzus';
    }
  };

  return (
    <header className="fixed top-0 left-0 w-full z-50 bg-surface-container-lowest border-b border-outline-variant shadow-sm flex justify-between items-center px-6 h-16">
      {/* Brand & Subtitle */}
      <div className="flex items-center gap-4">
        <span 
          className="font-display text-2xl font-bold text-primary cursor-pointer hover:opacity-90 select-none"
          onClick={() => setActivePage('overview')}
        >
          AstraFlow AI
        </span>
        
        {/* Dynamic page context label */}
        <span className="hidden md:inline-block text-outline font-sans text-sm border-l border-outline-variant pl-4">
          {getPageInfo()}
        </span>

        {/* Quick horizontal nav tab as seen in Image 2 header */}
        <div className="hidden lg:flex gap-1 ml-6 bg-surface-container-low p-1 rounded-sm">
          <button 
            onClick={() => setActivePage('overview')}
            className={`px-3 py-1 text-xs font-medium rounded-sm transition-all duration-200 ${
              activePage === 'overview' 
                ? 'bg-surface-container-lowest text-primary shadow-sm'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high/50'
            }`}
          >
            Overview
          </button>
          <button 
            onClick={() => setActivePage('live-map')}
            className={`px-3 py-1 text-xs font-medium rounded-sm transition-all duration-200 ${
              activePage === 'live-map' 
                ? 'bg-surface-container-lowest text-primary shadow-sm'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high/50'
            }`}
          >
            Live Map
          </button>
          <button 
            onClick={() => setActivePage('simulator')}
            className={`px-3 py-1 text-xs font-medium rounded-sm transition-all duration-200 ${
              activePage === 'simulator' 
                ? 'bg-surface-container-lowest text-primary shadow-sm'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high/50'
            }`}
          >
            Simulator
          </button>
        </div>
      </div>

      {/* Center Search bar */}
      <div className="flex-1 max-w-sm mx-8 relative hidden sm:block">
        <div className="relative flex items-center">
          <Search className="absolute left-3 w-4 h-4 text-on-surface-variant" />
          <input
            className="w-full h-9 pl-10 pr-4 bg-background border border-outline-variant rounded-sm focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-sans text-sm text-on-surface placeholder-on-surface-variant transition-all"
            placeholder={
              activePage === 'simulator' 
                ? "Search operational data..." 
                : activePage === 'hotspot-analytics'
                  ? "Search telemetry..."
                  : "Search operations..."
            }
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-4">
        {/* Alerts / Sensors */}
        <div className="flex items-center gap-2">
          {/* Sensors tab */}
          <button 
            className="text-on-surface-variant hover:bg-primary-container/10 transition-colors cursor-pointer active:scale-95 p-2 rounded-full relative"
            title="Sensor Health: Active"
          >
            <Radio className="w-5 h-5" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-primary-container rounded-full animate-pulse"></span>
          </button>

          {/* Notifications */}
          <button 
            className="text-on-surface-variant hover:bg-primary-container/10 transition-colors cursor-pointer active:scale-95 p-2 rounded-full relative"
            title="System Notifications"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-error rounded-full animate-ping"></span>
          </button>

          {/* Settings */}
          <button 
            className="text-on-surface-variant hover:bg-primary-container/10 transition-colors cursor-pointer active:scale-95 p-2 rounded-full"
            title="System Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Divider */}
        <div className="h-6 w-px bg-outline-variant hidden sm:block"></div>

        {/* Status Badge & Actions */}
        <div className="flex items-center gap-3">
          {/* Status pill layout */}
          <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-surface-container-low rounded-full border border-outline-variant select-none">
            <div className="w-2 h-2 rounded-full bg-primary-container shadow-[0_0_8px_rgba(0,209,255,0.6)]"></div>
            <span className="font-mono text-xs text-on-surface-variant">System: Optimal</span>
          </div>

          {/* Trigger backend data synchronization */}
          <button
            onClick={onDeploy}
            className="bg-primary text-on-primary px-4 py-2 rounded-sm font-sans font-semibold text-xs hover:bg-primary/95 transition-all shadow-[0_0_12px_rgba(0,103,127,0.2)] flex items-center gap-1.5 active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Data
          </button>

          {/* Profile Operator Pic */}
          <img
            alt="Operator Profile"
            className="w-8 h-8 rounded-full border border-outline-variant object-cover pointer-events-none select-none"
            src={getProfileImage()}
          />
        </div>
      </div>
    </header>
  );
}
