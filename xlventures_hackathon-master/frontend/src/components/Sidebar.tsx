import React, { useEffect } from 'react';
import { 
  LayoutDashboard, 
  Settings, 
  Users, 
  Send, 
  BarChart2
} from 'lucide-react';
import type { DashboardStats } from '../api';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  stats: DashboardStats | null;
  refreshStats: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  activeTab, 
  setActiveTab, 
  stats, 
  refreshStats 
}) => {
  useEffect(() => {
    const interval = setInterval(refreshStats, 8000);
    return () => clearInterval(interval);
  }, [refreshStats]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'campaign', label: 'New Campaign', icon: Settings },
    { id: 'leads', label: 'Leads', icon: Users },
    { id: 'execution', label: 'Execution', icon: Send },
  ];

  return (
    <aside className="w-64 min-h-screen bg-gradient-to-b from-[#060911] to-[#0e1322] border-r border-[rgba(99,102,241,0.1)] flex flex-col justify-between p-6">
      <div>
        {/* Logo and Brand */}
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <span className="text-xl">🎯</span>
          </div>
          <div>
            <h1 className="text-lg font-bold font-display bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              AI Prospector
            </h1>
            <p className="text-xs text-slate-500 uppercase tracking-widest font-semibold">
              Agentic B2B Lead Platform
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-200 ${
                  isActive 
                    ? 'bg-indigo-500/10 text-indigo-400 border-l-2 border-indigo-500' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon size={18} className={isActive ? 'text-indigo-400' : 'text-slate-400'} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Quick Stats Section */}
      <div className="border-t border-slate-800/60 pt-6">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-1.5">
          <BarChart2 size={12} />
          Quick Stats
        </h3>
        {stats ? (
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="bg-slate-900/50 rounded-xl p-2.5 border border-slate-800/40 hover:border-indigo-500/20 transition-all duration-300">
              <span className="block text-xs text-slate-500 font-medium">Campaigns</span>
              <strong className="text-base font-bold text-slate-200">{stats.total_campaigns}</strong>
            </div>
            <div className="bg-slate-900/50 rounded-xl p-2.5 border border-slate-800/40 hover:border-indigo-500/20 transition-all duration-300">
              <span className="block text-xs text-slate-500 font-medium">Total Leads</span>
              <strong className="text-base font-bold text-indigo-400">{stats.total_leads}</strong>
            </div>
            <div className="bg-slate-900/50 rounded-xl p-2.5 border border-slate-800/40 hover:border-indigo-500/20 transition-all duration-300">
              <span className="block text-xs text-slate-500 font-medium">Pending</span>
              <strong className="text-base font-bold text-amber-500">{stats.pending_approval}</strong>
            </div>
            <div className="bg-slate-900/50 rounded-xl p-2.5 border border-slate-800/40 hover:border-indigo-500/20 transition-all duration-300">
              <span className="block text-xs text-slate-500 font-medium">Approved</span>
              <strong className="text-base font-bold text-emerald-400">{stats.approved}</strong>
            </div>
          </div>
        ) : (
          <div className="animate-pulse space-y-2">
            <div className="h-10 bg-slate-800/40 rounded-xl"></div>
            <div className="h-10 bg-slate-800/40 rounded-xl"></div>
          </div>
        )}

        <div className="mt-6 text-center">
          <p className="text-[10px] text-slate-600 font-medium tracking-wide">
            Built for XL Ventures Hackathon
          </p>
          <p className="text-[9px] text-slate-700">
            © 2026 Agentic AI Platform
          </p>
        </div>
      </div>
    </aside>
  );
};
