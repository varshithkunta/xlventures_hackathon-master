import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  RefreshCw,
  Search,
  CheckSquare,
  Database,
  Clock,
  Compass,
  Cpu,
  Brain,
  Zap,
  User,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts';
import { api } from '../api';
import type { Campaign, DashboardStats, ActivityLog, Lead } from '../api';

interface DashboardProps {
  campaigns: Campaign[];
  stats: DashboardStats | null;
  refreshStats: (campaignId?: number) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  campaigns,
  stats: initialStats,
  refreshStats
}) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | undefined>(undefined);
  const [stats, setStats] = useState<DashboardStats | null>(initialStats);
  const [topLeads, setTopLeads] = useState<Lead[]>([]);
  const [scoreDistribution, setScoreDistribution] = useState<any[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [expandedActivityId, setExpandedActivityId] = useState<number | null>(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch Stats
      const statsRes = await api.getDashboardStats(selectedCampaignId);
      setStats(statsRes);

      // 2. Fetch Activities
      const activitiesRes = await api.getActivityLog(selectedCampaignId, 15);
      setActivities(activitiesRes);

      // 3. Fetch Top Leads (from the selected campaign or the first active one)
      let activeCampaignId = selectedCampaignId;
      if (!activeCampaignId && campaigns.length > 0) {
        activeCampaignId = campaigns[0].id;
      }

      if (activeCampaignId) {
        const leadsRes = await api.getLeads(activeCampaignId);
        const scoredLeads = leadsRes
          .filter(l => l.match_score > 0)
          .sort((a, b) => b.match_score - a.match_score)
          .slice(0, 3);
        setTopLeads(scoredLeads);

        // Compute Match Score Distribution
        const bins = { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 };
        leadsRes.forEach(l => {
          const s = l.match_score;
          if (s <= 20) bins['0-20']++;
          else if (s <= 40) bins['21-40']++;
          else if (s <= 60) bins['41-60']++;
          else if (s <= 80) bins['61-80']++;
          else bins['81-100']++;
        });
        const distData = Object.keys(bins).map(k => ({ name: k, leads: bins[k as keyof typeof bins] }));
        setScoreDistribution(distData);
      } else {
        setTopLeads([]);
        setScoreDistribution([]);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId, campaigns]);

  // Initial load & trigger update when selected campaign changes
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Auto-refresh interval
  useEffect(() => {
    let intervalId: any;
    if (autoRefresh) {
      intervalId = setInterval(() => {
        fetchDashboardData();
        refreshStats(selectedCampaignId);
      }, 10000);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [autoRefresh, fetchDashboardData, refreshStats, selectedCampaignId]);

  const getAgentIcon = (agent: string) => {
    switch (agent) {
      case 'Planner': return <Brain className="text-indigo-400" size={16} />;
      case 'Discovery Agent': return <Search className="text-blue-400" size={16} />;
      case 'Enrichment Agent': return <Database className="text-emerald-400" size={16} />;
      case 'Validation Agent': return <CheckSquare className="text-amber-400" size={16} />;
      case 'Execution Agent': return <Zap className="text-purple-400" size={16} />;
      case 'Human': return <User className="text-pink-400" size={16} />;
      case 'System': return <Cpu className="text-slate-400" size={16} />;
      default: return <Compass className="text-slate-400" size={16} />;
    }
  };

  const getAgentColorClass = (agent: string) => {
    switch (agent) {
      case 'Planner': return 'bg-indigo-500/10 border-indigo-500/30';
      case 'Discovery Agent': return 'bg-blue-500/10 border-blue-500/30';
      case 'Enrichment Agent': return 'bg-emerald-500/10 border-emerald-500/30';
      case 'Validation Agent': return 'bg-amber-500/10 border-amber-500/30';
      case 'Execution Agent': return 'bg-purple-500/10 border-purple-500/30';
      case 'Human': return 'bg-pink-500/10 border-pink-500/30';
      default: return 'bg-slate-500/10 border-slate-500/30';
    }
  };

  const getDotColorClass = (agent: string) => {
    switch (agent) {
      case 'Planner': return 'bg-indigo-500 ring-indigo-500/20';
      case 'Discovery Agent': return 'bg-blue-500 ring-blue-500/20';
      case 'Enrichment Agent': return 'bg-emerald-500 ring-emerald-500/20';
      case 'Validation Agent': return 'bg-amber-500 ring-amber-500/20';
      case 'Execution Agent': return 'bg-purple-500 ring-purple-500/20';
      case 'Human': return 'bg-pink-500 ring-pink-500/20';
      default: return 'bg-slate-500 ring-slate-500/20';
    }
  };

  // Score Radial Gauge parameters
  const avgScore = stats?.avg_match_score || 0;
  const radius = 60;
  const stroke = 8;
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (avgScore / 100) * circumference;

  const getGaugeColor = (score: number) => {
    if (score >= 70) return 'stroke-emerald-500';
    if (score >= 40) return 'stroke-amber-500';
    return 'stroke-red-500';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display text-slate-100 flex items-center gap-2">
            🏠 Pipeline Dashboard
          </h2>
          <p className="text-slate-400 text-sm">
            Real-time multi-agent activity and performance insights
          </p>
        </div>

        {/* Campaign Filter & Refresh Controls */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={selectedCampaignId === undefined ? '' : selectedCampaignId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedCampaignId(val === '' ? undefined : Number(val));
            }}
            className="flex-1 sm:flex-initial bg-[#0f1524] border border-slate-800 text-slate-200 text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-indigo-500 transition-colors"
          >
            <option value="">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="bg-[#0f1524] border border-slate-800 text-slate-400 hover:text-slate-200 p-2.5 rounded-xl hover:bg-slate-800/40 transition-colors"
            title="Refresh Data"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin text-indigo-400' : ''} />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      {stats ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Discovered', val: stats.discovered, color: 'border-t-blue-500/70', bg: 'shadow-blue-500/5', icon: '📥' },
            { label: 'Enriched', val: stats.enriched, color: 'border-t-emerald-500/70', bg: 'shadow-emerald-500/5', icon: '🔍' },
            { label: 'Pending Approval', val: stats.pending_approval, color: 'border-t-amber-500/70', bg: 'shadow-amber-500/5', icon: '⏳' },
            { label: 'Approved', val: stats.approved, color: 'border-t-indigo-500/70', bg: 'shadow-indigo-500/5', icon: '✅' },
            { label: 'Actioned', val: stats.actioned, color: 'border-t-purple-500/70', bg: 'shadow-purple-500/5', icon: '🚀' },
          ].map((card, i) => (
            <div
              key={i}
              className={`glass-panel border-t-2 ${card.color} rounded-2xl p-5 text-center flex flex-col justify-between hover:translate-y-[-4px] transition-all duration-300 shadow-md ${card.bg}`}
            >
              <div className="text-2xl mb-1">{card.icon}</div>
              <div className="text-3xl font-extrabold font-display text-slate-100">{card.val}</div>
              <div className="text-xs text-slate-400 uppercase tracking-widest font-semibold mt-1">
                {card.label}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 animate-pulse">
          {Array(5).fill(0).map((_, i) => (
            <div key={i} className="h-28 bg-[#0f1524]/60 border border-slate-800 rounded-2xl"></div>
          ))}
        </div>
      )}

      {/* Main Panel layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Funnel & Gauge Widget (Col-span 2) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Funnel widget */}
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-md font-bold font-display text-slate-200 mb-6 flex items-center gap-2">
              <TrendingUp size={18} className="text-indigo-400" />
              Pipeline Funnel Distribution
            </h3>

            {stats ? (
              <div className="space-y-4">
                {[
                  { stage: 'Discovered', count: stats.discovered, color: 'bg-blue-500/80 shadow-blue-500/20' },
                  { stage: 'Enriched', count: stats.enriched, color: 'bg-emerald-500/80 shadow-emerald-500/20' },
                  { stage: 'Validated (HITL)', count: stats.validated + stats.pending_approval, color: 'bg-amber-500/80 shadow-amber-500/20' },
                  { stage: 'Approved', count: stats.approved, color: 'bg-indigo-500/80 shadow-indigo-500/20' },
                  { stage: 'Actioned', count: stats.actioned, color: 'bg-purple-500/80 shadow-purple-500/20' },
                ].map((item, idx, arr) => {
                  const maxCount = Math.max(...arr.map(a => a.count)) || 1;
                  const percentWidth = (item.count / maxCount) * 100;
                  return (
                    <div key={idx} className="flex items-center gap-4">
                      <div className="w-32 text-xs font-semibold text-slate-400">{item.stage}</div>
                      <div className="flex-1 bg-slate-900/60 rounded-lg h-7 overflow-hidden border border-slate-800/40 relative">
                        <div
                          className={`h-full ${item.color} rounded-l-lg transition-all duration-1000 ease-out shadow-inner`}
                          style={{ width: `${percentWidth}%` }}
                        ></div>
                        <span className="absolute left-3 top-1 text-[11px] font-bold text-slate-200">
                          {item.count} Leads
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3 animate-pulse">
                {Array(5).fill(0).map((_, i) => (
                  <div key={i} className="h-7 bg-slate-900/60 border border-slate-800 rounded-lg"></div>
                ))}
              </div>
            )}
          </div>

          {/* Match Score Distribution Chart */}
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-md font-bold font-display text-slate-200 mb-6 flex items-center gap-2">
              <Zap size={18} className="text-indigo-400" />
              Match Score Distribution
            </h3>
            
            {scoreDistribution.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scoreDistribution} margin={{ top: 10, right: 30, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis 
                      dataKey="name" 
                      stroke="#475569" 
                      tick={{ fill: '#94a3b8', fontSize: 12 }} 
                      axisLine={false} 
                      tickLine={false}
                    />
                    <YAxis 
                      stroke="#475569" 
                      tick={{ fill: '#94a3b8', fontSize: 12 }} 
                      axisLine={false} 
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip 
                      cursor={{ fill: 'rgba(99, 102, 241, 0.1)' }}
                      contentStyle={{ backgroundColor: '#0f1524', border: '1px solid #1e293b', borderRadius: '8px', color: '#f1f5f9' }}
                      itemStyle={{ color: '#818cf8', fontWeight: 'bold' }}
                    />
                    <Bar dataKey="leads" fill="#818cf8" radius={[4, 4, 0, 0]} barSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-64 text-slate-500 animate-pulse bg-slate-900/20 rounded-xl">
                <div className="text-sm">No score distribution data available.</div>
              </div>
            )}
          </div>

          {/* Top High Match leads list */}
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-md font-bold font-display text-slate-200 mb-5 flex items-center gap-2">
              <Zap size={18} className="text-indigo-400" />
              🔥 Top High-Match Prospects
            </h3>

            {topLeads.length > 0 ? (
              <div className="space-y-4">
                {topLeads.map((lead) => {
                  const ed = lead.enriched_data || {};
                  return (
                    <div
                      key={lead.id}
                      className="bg-slate-900/40 border border-slate-800/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-indigo-500/30 transition-all duration-300"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-700 flex items-center justify-center font-bold text-slate-200 shadow-md">
                          {lead.company_name[0]}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-sm text-slate-200">{lead.company_name}</h4>
                            {ed.is_mock && (
                              <span className="bg-amber-500/20 text-amber-400 text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wide">
                                Mock
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-indigo-400 hover:underline">
                            🌐 {lead.domain}
                          </span>
                        </div>
                      </div>

                      {/* Info badges */}
                      <div className="flex flex-wrap gap-2">
                        {ed.industry && (
                          <span className="bg-blue-950/40 border border-blue-800/40 text-blue-300 text-[10px] px-2 py-0.5 rounded-full font-medium">
                            🏢 {ed.industry.split(' / ')[1] || ed.industry}
                          </span>
                        )}
                        {ed.employees && (
                          <span className="bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-medium">
                            👥 {ed.employees} emp
                          </span>
                        )}
                        {ed.funding_stage && (
                          <span className="bg-purple-950/40 border border-purple-800/40 text-purple-300 text-[10px] px-2 py-0.5 rounded-full font-medium">
                            💰 {ed.funding_stage}
                          </span>
                        )}
                      </div>

                      {/* Score Indicator */}
                      <div className="flex items-center gap-2.5">
                        <div className="text-right">
                          <div className="text-xs text-slate-400 uppercase tracking-widest font-semibold leading-none">
                            Match Score
                          </div>
                          <div className="text-sm font-extrabold text-indigo-400 leading-tight">
                            {lead.match_score}%
                          </div>
                        </div>
                        <div className="w-16 bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700/50">
                          <div
                            className={`h-full rounded-full ${lead.match_score >= 70
                                ? 'bg-emerald-500'
                                : lead.match_score >= 45
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                              }`}
                            style={{ width: `${lead.match_score}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-slate-900/20 border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
                No high-match prospects verified yet. Go to New Campaign to create a campaign and run discovery!
              </div>
            )}
          </div>
        </div>

        {/* Average Score Gauge & Live Timeline Activity Feed */}
        <div className="space-y-6">
          {/* Circular average gauge */}
          <div className="glass-panel rounded-2xl p-6 text-center">
            <h3 className="text-md font-bold font-display text-slate-200 mb-4 flex items-center justify-center gap-2">
              🎯 Average Match Score
            </h3>

            {stats ? (
              <div className="flex flex-col items-center">
                <div className="relative flex items-center justify-center">
                  <svg className="w-36 h-36 transform -rotate-90">
                    {/* Background Circle */}
                    <circle
                      className="text-slate-800"
                      strokeWidth={stroke}
                      stroke="currentColor"
                      fill="transparent"
                      r={normalizedRadius}
                      cx={radius}
                      cy={radius}
                    />
                    {/* Foreground Circle */}
                    <circle
                      className={`transition-all duration-1000 ease-out ${getGaugeColor(avgScore)}`}
                      strokeWidth={stroke}
                      strokeDasharray={circumference + ' ' + circumference}
                      style={{ strokeDashoffset }}
                      strokeLinecap="round"
                      fill="transparent"
                      r={normalizedRadius}
                      cx={radius}
                      cy={radius}
                    />
                  </svg>
                  {/* Center Text */}
                  <div className="absolute text-3xl font-black font-display text-slate-100">
                    {avgScore.toFixed(0)}
                  </div>
                </div>
                <div className="mt-3 text-xs text-slate-400 max-w-[180px] mx-auto leading-relaxed">
                  Average match confidence quality across all active campaign pipeline prospects
                </div>
              </div>
            ) : (
              <div className="h-32 bg-slate-900/60 border border-slate-800 rounded-2xl animate-pulse"></div>
            )}
          </div>

          {/* Performance summary details */}
          {stats && (
            <div className="glass-panel rounded-2xl p-5 space-y-3.5 text-sm bg-slate-900/30">
              <div className="flex justify-between items-center pb-2 border-b border-slate-800/60">
                <span className="text-slate-400">Total Found Leads</span>
                <span className="font-semibold text-slate-200">{stats.total_leads}</span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-800/60">
                <span className="text-slate-400">HITL Auto-Rejected</span>
                <span className="font-semibold text-red-400">{stats.rejected}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Outreach Actions Sent</span>
                <span className="font-semibold text-purple-400">{stats.total_actions}</span>
              </div>
            </div>
          )}

          {/* Live Activity Stream */}
          <div className="glass-panel rounded-2xl p-6 flex flex-col max-h-[480px]">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-md font-bold font-display text-slate-200 flex items-center gap-2">
                <Clock size={18} className="text-indigo-400" />
                Live Agent Stream
              </h3>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="rounded border-slate-800 bg-[#0f1524] text-indigo-500 focus:ring-0 focus:ring-offset-0 focus:outline-none w-3.5 h-3.5 cursor-pointer"
                />
                Sync (10s)
              </label>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-4">
              {activities.length > 0 ? (
                <div className="border-l-2 border-dashed border-indigo-950 pl-4 ml-2.5 space-y-5">
                  {activities.map((item) => {
                    const isExpanded = expandedActivityId === item.id;
                    const date = new Date(item.created_at);
                    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                    return (
                      <div key={item.id} className="relative">
                        {/* Dot indicator */}
                        <div
                          className={`absolute w-3 h-3 rounded-full -left-[22.5px] top-1.5 ring-4 ${getDotColorClass(
                            item.agent_name
                          )}`}
                        ></div>

                        {/* Content Card */}
                        <div className="bg-[#0b0e17] border border-slate-800/40 hover:border-slate-800 rounded-xl p-3.5 transition-colors">
                          <div className="flex justify-between items-center gap-2">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getAgentColorClass(
                              item.agent_name
                            )} flex items-center gap-1`}>
                              {getAgentIcon(item.agent_name)}
                              {item.agent_name}
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium">
                              {timeStr}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-200 mt-2">
                            {item.action}
                          </div>
                          {item.details && (
                            <div className="mt-1.5">
                              {isExpanded ? (
                                <p className="text-[11px] text-slate-400 leading-normal whitespace-pre-wrap">
                                  {item.details}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {item.details}
                                </p>
                              )}
                              <button
                                onClick={() => setExpandedActivityId(isExpanded ? null : item.id)}
                                className="text-[10px] text-indigo-400 font-bold flex items-center gap-0.5 mt-1 hover:underline focus:outline-none"
                              >
                                {isExpanded ? (
                                  <>Show less <ChevronUp size={10} /></>
                                ) : (
                                  <>Show details <ChevronDown size={10} /></>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center text-slate-500 text-xs py-8">
                  No activity logged yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
