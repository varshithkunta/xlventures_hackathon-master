import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Mail,
  Send,
  Database,
  CheckCircle,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  UserCheck,
  Search
} from 'lucide-react';
import { api } from '../api';
import type { Campaign, Lead } from '../api';

interface LeadsListProps {
  campaigns: Campaign[];
  refreshStats: () => void;
}

export const LeadsList: React.FC<LeadsListProps> = ({ campaigns, refreshStats }) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);

  // Card-specific loading/action states
  const [loadingLeads, setLoadingLeads] = useState<{ [id: number]: string }>({});
  const [expandedLeads, setExpandedLeads] = useState<{ [id: number]: boolean }>({});
  const [rejectionFeedback, setRejectionFeedback] = useState<{ [id: number]: string }>({});
  const [showRejectForm, setShowRejectForm] = useState<{ [id: number]: boolean }>({});
  const [emailSandbox, setEmailSandbox] = useState<{ [id: number]: { subject: string; body: string; isMock?: boolean } | null }>({});

  // Initialize selected campaign if not set
  useEffect(() => {
    if (!selectedCampaignId && campaigns.length > 0) {
      setSelectedCampaignId(campaigns[0].id);
    }
  }, [campaigns, selectedCampaignId]);

  const fetchLeads = useCallback(async () => {
    if (!selectedCampaignId) return;
    setLoading(true);
    try {
      const activeFilter = statusFilter === 'All' ? undefined : statusFilter;
      const res = await api.getLeads(selectedCampaignId, activeFilter);
      setLeads(res);
    } catch (err) {
      console.error('Error fetching leads:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId, statusFilter]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  // Batch actions handlers
  const handleBatchApprove = async () => {
    const validatedLeads = leads.filter(l => l.status === 'validated');
    if (validatedLeads.length === 0) return;

    setLoading(true);
    try {
      await Promise.all(validatedLeads.map(l => api.approveLead(l.id)));
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('Batch approval failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBatchEnrich = async () => {
    const discoveredLeads = leads.filter(l => l.status === 'discovered');
    if (discoveredLeads.length === 0) return;

    setLoading(true);
    try {
      await Promise.all(discoveredLeads.map(l => api.enrichLead(l.id)));
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('Batch enrichment failed:', err);
    } finally {
      setLoading(false);
    }
  };

  // Lead card specific actions
  const handleEnrichSingle = async (leadId: number) => {
    setLoadingLeads(prev => ({ ...prev, [leadId]: 'enriching' }));
    try {
      await api.enrichLead(leadId);
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('Enrichment failed:', err);
    } finally {
      setLoadingLeads(prev => {
        const copy = { ...prev };
        delete copy[leadId];
        return copy;
      });
    }
  };

  const handleApproveSingle = async (leadId: number) => {
    setLoadingLeads(prev => ({ ...prev, [leadId]: 'approving' }));
    try {
      await api.approveLead(leadId);
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('Approval failed:', err);
    } finally {
      setLoadingLeads(prev => {
        const copy = { ...prev };
        delete copy[leadId];
        return copy;
      });
    }
  };

  const handleRejectSingle = async (leadId: number) => {
    const reason = rejectionFeedback[leadId];
    if (!reason || !reason.trim()) return;

    setLoadingLeads(prev => ({ ...prev, [leadId]: 'rejecting' }));
    try {
      await api.rejectLead(leadId, reason);
      // Clean states
      setShowRejectForm(prev => ({ ...prev, [leadId]: false }));
      setRejectionFeedback(prev => ({ ...prev, [leadId]: '' }));
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('Rejection failed:', err);
    } finally {
      setLoadingLeads(prev => {
        const copy = { ...prev };
        delete copy[leadId];
        return copy;
      });
    }
  };

  const handleDraftEmail = async (leadId: number) => {
    setLoadingLeads(prev => ({ ...prev, [leadId]: 'drafting' }));
    try {
      const res = await api.executeAction(leadId, 'email');
      const emailRes = res.result?.email || res.result || {};
      setEmailSandbox(prev => ({
        ...prev,
        [leadId]: {
          subject: emailRes.subject || 'Outreach from Agentic AI',
          body: emailRes.body || '',
          isMock: emailRes.is_mock
        }
      }));
    } catch (err) {
      console.error('Failed to generate draft:', err);
    } finally {
      setLoadingLeads(prev => {
        const copy = { ...prev };
        delete copy[leadId];
        return copy;
      });
    }
  };

  const handleSendEmailMock = async (leadId: number) => {
    setLoadingLeads(prev => ({ ...prev, [leadId]: 'sending_email' }));
    // Simulate sending email
    await new Promise(resolve => setTimeout(resolve, 1000));
    setEmailSandbox(prev => ({ ...prev, [leadId]: null }));
    await fetchLeads(); // Backend will update status to actioned inside execution node if they integrated, otherwise we call actioned
    refreshStats();
    setLoadingLeads(prev => {
      const copy = { ...prev };
      delete copy[leadId];
      return copy;
    });
  };

  const handleCrmTaskSingle = async (leadId: number) => {
    setLoadingLeads(prev => ({ ...prev, [leadId]: 'crm' }));
    try {
      await api.executeAction(leadId, 'crm_task');
      await fetchLeads();
      refreshStats();
    } catch (err) {
      console.error('CRM task generation failed:', err);
    } finally {
      setLoadingLeads(prev => {
        const copy = { ...prev };
        delete copy[leadId];
        return copy;
      });
    }
  };

  const toggleLeadExpanded = (leadId: number) => {
    setExpandedLeads(prev => ({ ...prev, [leadId]: !prev[leadId] }));
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'discovered': return 'bg-blue-500/10 border-blue-500/30 text-blue-400';
      case 'enriched': return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
      case 'validated': return 'bg-amber-500/10 border-amber-500/30 text-amber-400';
      case 'approved': return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400';
      case 'rejected': return 'bg-red-500/10 border-red-500/30 text-red-400';
      case 'actioned': return 'bg-purple-500/10 border-purple-500/30 text-purple-400';
      default: return 'bg-slate-800 border-slate-700 text-slate-400';
    }
  };

  const statusOptions = ['All', 'discovered', 'enriched', 'validated', 'approved', 'rejected', 'actioned'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold font-display text-slate-100 flex items-center gap-2">
          📋 Lead Management Dashboard
        </h2>
        <p className="text-slate-400 text-sm">
          Review prospect match scores, inspect company metadata, approve pipelines, or initiate custom outreach
        </p>
      </div>

      {/* Global Search Bar */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <Search size={18} className="text-slate-500" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by company name, industry, employees, or tech stack..."
          className="w-full bg-[#0f1524] border border-slate-800 focus:border-indigo-500 rounded-xl pl-11 pr-4 py-3 text-sm text-slate-200 focus:outline-none transition-colors"
        />
      </div>

      {/* Campaign selection & Filters tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <select
          value={selectedCampaignId || ''}
          onChange={(e) => setSelectedCampaignId(Number(e.target.value))}
          className="bg-[#0f1524] border border-slate-800 text-slate-200 text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-indigo-500 transition-colors max-w-sm"
        >
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              📁 {c.name}
            </option>
          ))}
        </select>

        {/* Tab filters */}
        <div className="flex flex-wrap gap-2">
          {statusOptions.map((opt) => (
            <button
              key={opt}
              onClick={() => setStatusFilter(opt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 ${statusFilter === opt
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/30'
                  : 'bg-slate-900/60 border border-slate-800/40 text-slate-400 hover:text-slate-200'
                }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {/* Batch Actions Row */}
      {leads.length > 0 && (
        <div className="flex flex-wrap gap-3 items-center bg-[#0f1524]/30 border border-slate-850 p-4 rounded-xl">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-widest mr-2">
            Batch Actions:
          </span>
          <button
            onClick={handleBatchApprove}
            disabled={loading || leads.filter(l => l.status === 'validated').length === 0}
            className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 px-3.5 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            ✅ Approve All Validated ({leads.filter(l => l.status === 'validated').length})
          </button>
          <button
            onClick={handleBatchEnrich}
            disabled={loading || leads.filter(l => l.status === 'discovered').length === 0}
            className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 px-3.5 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            🔄 Enrich All Discovered ({leads.filter(l => l.status === 'discovered').length})
          </button>
        </div>
      )}

      {/* Leads Listing */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
            <Loader2 className="animate-spin text-indigo-500" size={32} />
            <span className="text-sm">Fetching campaign prospects...</span>
          </div>
        ) : leads.length > 0 ? (
          leads.filter((lead) => {
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            const ed = lead.enriched_data;
            return (
              lead.company_name.toLowerCase().includes(q) ||
              lead.domain.toLowerCase().includes(q) ||
              (ed?.industry && ed.industry.toLowerCase().includes(q)) ||
              (ed?.employees && ed.employees.toString().includes(q)) ||
              (ed?.tech_stack && ed.tech_stack.some(t => t.toLowerCase().includes(q)))
            );
          }).map((lead) => {
            const ed = lead.enriched_data;
            const isLeadLoading = loadingLeads[lead.id];
            const isLeadExpanded = expandedLeads[lead.id];
            const isRejecting = showRejectForm[lead.id];
            const emailData = emailSandbox[lead.id];

            return (
              <div
                key={lead.id}
                className="glass-panel rounded-2xl p-5 hover:border-indigo-500/20 transition-all duration-300 relative overflow-hidden"
              >
                {/* Score border gradient line */}
                <div
                  className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${lead.match_score >= 70
                      ? 'from-emerald-500 to-teal-400'
                      : lead.match_score >= 45
                        ? 'from-amber-500 to-orange-400'
                        : 'from-red-500 to-rose-400'
                    }`}
                ></div>

                {/* Lead Card Header */}
                <div className="flex flex-col md:flex-row justify-between items-start gap-4 mb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-slate-100 font-extrabold text-lg shadow-md shadow-indigo-500/5">
                      {lead.company_name[0]}
                    </div>
                    <div>
                      <div className="flex items-center flex-wrap gap-2.5">
                        <h3 className="text-base font-bold font-display text-slate-100">
                          {lead.company_name}
                        </h3>
                        <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded border uppercase tracking-wider ${getStatusBadgeClass(
                          lead.status
                        )}`}>
                          {lead.status}
                        </span>
                        {ed?.is_mock && (
                          <span className="bg-amber-500/20 text-amber-400 border border-amber-500/20 text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wide">
                            Mock
                          </span>
                        )}
                      </div>
                      <a
                        href={`http://${lead.domain}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-400 flex items-center gap-1 mt-1 hover:underline w-fit"
                      >
                        🌐 {lead.domain} <ExternalLink size={10} />
                      </a>
                    </div>
                  </div>

                  {/* Match score display */}
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest leading-none">
                        Match Score
                      </div>
                      <strong className="text-lg font-black font-display text-indigo-400 leading-tight block mt-0.5">
                        {lead.match_score.toFixed(0)}%
                      </strong>
                    </div>
                    <div className="w-24 bg-slate-900 border border-slate-800 rounded-full h-2 overflow-hidden">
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

                {/* Enriched Data pills */}
                {ed && (
                  <div className="mb-4">
                    <div className="flex flex-wrap gap-2 mb-3">
                      {ed.industry && (
                        <span className="bg-blue-950/20 border border-blue-900/30 text-blue-300 text-[10px] px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wide">
                          🏢 {ed.industry}
                        </span>
                      )}
                      {ed.employees && (
                        <span className="bg-emerald-950/20 border border-emerald-900/30 text-emerald-300 text-[10px] px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wide">
                          👥 {ed.employees} employees
                        </span>
                      )}
                      {ed.revenue && (
                        <span className="bg-amber-950/20 border border-amber-900/30 text-amber-300 text-[10px] px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wide">
                          💰 ${ed.revenue.toLocaleString()} revenue
                        </span>
                      )}
                      {ed.funding_stage && (
                        <span className="bg-purple-950/20 border border-purple-900/30 text-purple-300 text-[10px] px-2.5 py-1 rounded-lg font-semibold uppercase tracking-wide">
                          ⚡ {ed.funding_stage}
                        </span>
                      )}
                    </div>

                    {ed.tech_stack && ed.tech_stack.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3.5">
                        {ed.tech_stack.map(tech => (
                          <span
                            key={tech}
                            className="bg-slate-900/80 border border-slate-800/60 rounded-md px-2 py-0.5 text-[10px] font-medium text-slate-400"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}

                    {ed.description && (
                      <p className="text-xs text-slate-400 italic bg-slate-950/30 border border-slate-850 p-3 rounded-xl leading-relaxed">
                        &ldquo;{ed.description}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Expandable Contacts list */}
                {lead.contacts && lead.contacts.length > 0 && (
                  <div className="border-t border-slate-800/50 pt-4 mt-4">
                    <button
                      onClick={() => toggleLeadExpanded(lead.id)}
                      className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 font-bold focus:outline-none"
                    >
                      {isLeadExpanded ? (
                        <>Hide Contacts <ChevronUp size={14} /></>
                      ) : (
                        <>View Verified Contacts ({lead.contacts.length}) <ChevronDown size={14} /></>
                      )}
                    </button>

                    {isLeadExpanded && (
                      <div className="mt-3.5 overflow-x-auto">
                        <table className="min-w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-800 text-slate-500 font-bold uppercase tracking-wider">
                              <th className="py-2 pr-4">Name</th>
                              <th className="py-2 px-4">Title</th>
                              <th className="py-2 pl-4">Outreach Coordinate</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/40">
                            {lead.contacts.map((c) => (
                              <tr key={c.id} className="text-slate-300 font-medium">
                                <td className="py-3.5 pr-4 font-bold text-slate-200">👤 {c.name}</td>
                                <td className="py-3.5 px-4 text-slate-400">💼 {c.title}</td>
                                <td className="py-3.5 pl-4 font-mono text-[11px] text-slate-350 flex items-center gap-1.5 flex-wrap">
                                  <span className="flex items-center gap-1 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-indigo-400">
                                    {c.verified && <span className="text-[10px]" title="Email Verified">✅</span>}
                                    {c.email}
                                  </span>
                                  {c.linkedin_url && (
                                    <a
                                      href={c.linkedin_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-xs bg-[#0a66c2]/10 hover:bg-[#0a66c2]/20 border border-[#0a66c2]/20 text-[#0a66c2] px-2 py-0.5 rounded font-bold transition-colors"
                                    >
                                      LinkedIn
                                    </a>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Lead Action Buttons */}
                <div className="flex flex-wrap gap-2.5 mt-4 pt-4 border-t border-slate-800/50">
                  {/* Context button: Enrich */}
                  {lead.status === 'discovered' && (
                    <button
                      onClick={() => handleEnrichSingle(lead.id)}
                      disabled={!!isLeadLoading}
                      className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/25 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      {isLeadLoading === 'enriching' ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Database size={13} />
                      )}
                      Enrich Company
                    </button>
                  )}

                  {/* Context buttons: Approve / Reject */}
                  {(lead.status === 'validated' || lead.status === 'enriched') && (
                    <>
                      <button
                        onClick={() => handleApproveSingle(lead.id)}
                        disabled={!!isLeadLoading}
                        className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/25 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isLeadLoading === 'approving' ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <CheckCircle size={13} />
                        )}
                        Approve Lead
                      </button>
                      <button
                        onClick={() => setShowRejectForm(prev => ({ ...prev, [lead.id]: !prev[lead.id] }))}
                        disabled={!!isLeadLoading}
                        className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <X size={13} />
                        Reject Lead
                      </button>
                    </>
                  )}

                  {/* Context buttons: Outbox Drafting / CRM sync */}
                  {(lead.status === 'approved' || lead.status === 'actioned') && (
                    <>
                      <button
                        onClick={() => handleDraftEmail(lead.id)}
                        disabled={!!isLeadLoading}
                        className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/25 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isLeadLoading === 'drafting' ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Mail size={13} />
                        )}
                        Draft outreach
                      </button>
                      <button
                        onClick={() => handleCrmTaskSingle(lead.id)}
                        disabled={!!isLeadLoading}
                        className="bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/25 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        {isLeadLoading === 'crm' ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <UserCheck size={13} />
                        )}
                        Sync to CRM
                      </button>
                    </>
                  )}
                </div>

                {/* Inline Rejection Reason Form */}
                {isRejecting && (
                  <div className="bg-red-950/10 border border-red-900/30 rounded-xl p-4 mt-4 space-y-3.5">
                    <label className="block text-xs font-bold text-red-400 uppercase tracking-wide">
                      Specify Rejection Reason (Memory Feedback)
                    </label>
                    <textarea
                      value={rejectionFeedback[lead.id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRejectionFeedback(prev => ({ ...prev, [lead.id]: val }));
                      }}
                      placeholder="e.g. Size of company has ballooned past ICP, or company is focus-pivoting..."
                      rows={3}
                      className="w-full bg-slate-900 border border-slate-800 focus:border-red-500 rounded-xl p-3 text-xs text-slate-200 focus:outline-none transition-colors"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleRejectSingle(lead.id)}
                        disabled={!rejectionFeedback[lead.id]?.trim() || isLeadLoading === 'rejecting'}
                        className="bg-red-500 text-slate-100 px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all hover:bg-red-600 disabled:opacity-50"
                      >
                        {isLeadLoading === 'rejecting' && <Loader2 size={12} className="animate-spin" />}
                        Confirm Reject
                      </button>
                      <button
                        onClick={() => setShowRejectForm(prev => ({ ...prev, [lead.id]: false }))}
                        className="bg-slate-900 border border-slate-850 hover:bg-slate-800 px-4 py-2 rounded-lg text-xs font-bold text-slate-400 transition-all"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Email Outbox Preview sandbox */}
                {emailData && (
                  <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 mt-4 space-y-4">
                    <div className="border-b border-slate-800 pb-2 flex justify-between items-center">
                      <span className="text-xs font-bold font-display text-slate-300 flex items-center gap-1">
                        ✉️ Outreach Email Mockup Sandbox
                      </span>
                      {emailData.isMock && (
                        <span className="bg-amber-500/20 text-amber-400 border border-amber-500/20 text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase">
                          LLM Mock Draft
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-400 space-y-1 leading-normal font-medium bg-slate-900/30 p-3 rounded-lg border border-slate-850/60">
                      <div>
                        <strong>To:</strong>{' '}
                        {lead.contacts[0]?.name ? `${lead.contacts[0].name} <${lead.contacts[0].email}>` : 'Decision Maker'}
                      </div>
                      <div>
                        <strong>Subject:</strong> {emailData.subject}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
                          Edit Subject Line
                        </span>
                        <input
                          type="text"
                          value={emailData.subject}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEmailSandbox(prev => ({
                              ...prev,
                              [lead.id]: { ...prev[lead.id]!, subject: val }
                            }));
                          }}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-200"
                        />
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
                          Edit Body Paragraphs
                        </span>
                        <textarea
                          value={emailData.body}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEmailSandbox(prev => ({
                              ...prev,
                              [lead.id]: { ...prev[lead.id]!, body: val }
                            }));
                          }}
                          rows={6}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 leading-relaxed font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => handleSendEmailMock(lead.id)}
                        disabled={isLeadLoading === 'sending_email'}
                        className="bg-indigo-500 hover:bg-indigo-600 text-slate-100 px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all"
                      >
                        {isLeadLoading === 'sending_email' ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Send size={12} />
                        )}
                        Send Outreach
                      </button>
                      <button
                        onClick={() => setEmailSandbox(prev => ({ ...prev, [lead.id]: null }))}
                        className="bg-slate-900 border border-slate-850 hover:bg-slate-800 px-4 py-2 rounded-lg text-xs font-bold text-slate-400 transition-all"
                      >
                        Close Sandbox
                      </button>
                    </div>
                  </div>
                )}

                {/* Display rejection reason warning box if available */}
                {lead.rejection_reason && (
                  <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3.5 rounded-xl text-xs flex items-center gap-2 mt-4 font-semibold">
                    <AlertTriangle size={14} className="flex-shrink-0" />
                    <span>Rejection Feedback: &ldquo;{lead.rejection_reason}&rdquo;</span>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="glass-panel border-dashed border-slate-800 rounded-2xl p-12 text-center text-slate-400 text-sm">
            No leads found matching current campaign filter criteria. Make sure to run discovery!
          </div>
        )}
      </div>
    </div>
  );
};
