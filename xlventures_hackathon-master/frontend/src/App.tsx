import { useState, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { CampaignForm } from './components/CampaignForm';
import { LeadsList } from './components/LeadsList';
import { ExecutionHub } from './components/ExecutionHub';
import { api } from './api';
import type { Campaign, DashboardStats } from './api';
import { AlertCircle, RefreshCw } from 'lucide-react';

function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const [initLoading, setInitLoading] = useState(true);

  // Fetch initial campaign and stats data
  const loadData = useCallback(async () => {
    setBackendOffline(false);
    try {
      const camps = await api.listCampaigns();
      setCampaigns(camps);

      const dStats = await api.getDashboardStats();
      setStats(dStats);
    } catch (err) {
      console.error('Failed to connect to backend API:', err);
      setBackendOffline(true);
    } finally {
      setInitLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshStatsOnly = useCallback(async (campaignId?: number) => {
    try {
      const dStats = await api.getDashboardStats(campaignId);
      setStats(dStats);
    } catch (err) {
      console.error('Failed to sync background stats:', err);
    }
  }, []);

  const handleRefreshCampaigns = async () => {
    try {
      const camps = await api.listCampaigns();
      setCampaigns(camps);
    } catch (err) {
      console.error('Failed to refresh campaigns list:', err);
    }
  };

  if (initLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#090d16] text-slate-400 gap-3">
        <RefreshCw className="animate-spin text-indigo-500" size={36} />
        <h2 className="text-sm font-semibold uppercase tracking-wider font-display">
          Initializing AI Prospector...
        </h2>
      </div>
    );
  }

  if (backendOffline) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#090d16] p-6 text-center">
        <div className="max-w-md bg-red-950/15 border border-red-500/20 rounded-2xl p-8 shadow-2xl flex flex-col items-center gap-4">
          <AlertCircle size={48} className="text-red-500" />
          <h2 className="text-xl font-bold font-display text-slate-100">
            Backend Connection Offline
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            We cannot connect to the FastAPI backend API on port <code className="text-indigo-400 font-mono">8000</code>.
            Please ensure that your Python environment is active and the main server is running:
          </p>
          <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 w-full text-left text-xs font-mono text-slate-300">
            cd backend<br />
            python main.py
          </div>
          <button
            onClick={loadData}
            className="mt-2 w-full bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-slate-100 font-bold py-2.5 rounded-xl text-sm transition-all"
          >
            Retry Connection Link
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#090d16]">
      {/* Sidebar navigation */}
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        stats={stats}
        refreshStats={refreshStatsOnly}
      />

      {/* Main Panel Content Area */}
      <main className="flex-1 p-8 overflow-y-auto max-w-6xl mx-auto">
        {activeTab === 'dashboard' && (
          <Dashboard 
            campaigns={campaigns} 
            stats={stats} 
            refreshStats={refreshStatsOnly} 
          />
        )}
        {activeTab === 'campaign' && (
          <CampaignForm 
            campaigns={campaigns} 
            refreshCampaigns={handleRefreshCampaigns} 
          />
        )}
        {activeTab === 'leads' && (
          <LeadsList 
            campaigns={campaigns} 
            refreshStats={loadData} 
          />
        )}
        {activeTab === 'execution' && (
          <ExecutionHub 
            campaigns={campaigns} 
          />
        )}
      </main>
    </div>
  );
}

export default App;
