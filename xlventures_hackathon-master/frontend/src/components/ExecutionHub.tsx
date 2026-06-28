import React, { useState, useEffect, useCallback } from 'react';
import { 
  Mail, 
  Send, 
  Download, 
  Loader2, 
  ChevronDown,
  ChevronUp,
  FileText,
  UserCheck
} from 'lucide-react';
import { api } from '../api';
import type { Campaign, Lead } from '../api';

interface ExecutionHubProps {
  campaigns: Campaign[];
}

export const ExecutionHub: React.FC<ExecutionHubProps> = ({ campaigns }) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'email' | 'crm' | 'export'>('email');
  
  // Leads states
  const [approvedLeads, setApprovedLeads] = useState<Lead[]>([]);
  const [actionedLeads, setActionedLeads] = useState<Lead[]>([]);
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Draft / Action states
  const [generatingDraftId, setGeneratingDraftId] = useState<number | null>(null);
  const [emailSandbox, setEmailSandbox] = useState<{ [id: number]: { subject: string; body: string; isMock?: boolean } | null }>({});
  const [expandedApprovedLeads, setExpandedApprovedLeads] = useState<{ [id: number]: boolean }>({});
  const [sendingEmailId, setSendingEmailId] = useState<number | null>(null);
  const [syncingCrmId, setSyncingCrmId] = useState<number | null>(null);

  // Set default campaign on mount
  useEffect(() => {
    if (!selectedCampaignId && campaigns.length > 0) {
      setSelectedCampaignId(campaigns[0].id);
    }
  }, [campaigns, selectedCampaignId]);

  const emailTemplates: Record<string, string> = {
    "Direct/Concise Pitch": "Hi [Name],\n\nI noticed [Company] is growing rapidly. Our platform can help you scale your operations efficiently.\n\nAre you open to a quick 10-min chat next week?\n\nBest,\n[Your Name]",
    "Problem-First Pitch": "Hi [Name],\n\nMost teams at [Company]'s stage struggle with manual, time-consuming processes.\n\nWe built a solution that automates this workflow, saving hours of work. Would you be interested in seeing how it works?\n\nBest,\n[Your Name]",
    "Follow-up Draft": "Hi [Name],\n\nJust floating this to the top of your inbox. Are you still focused on improving your pipeline this quarter?\n\nHappy to share some insights on how similar companies are solving this.\n\nBest,\n[Your Name]"
  };

  const fetchCampaignLeads = useCallback(async () => {
    if (!selectedCampaignId) return;
    setLoading(true);
    try {
      // Fetch approved, actioned, and all leads for table index
      const approved = await api.getLeads(selectedCampaignId, 'approved');
      const actioned = await api.getLeads(selectedCampaignId, 'actioned');
      const all = await api.getLeads(selectedCampaignId);

      setApprovedLeads(approved);
      setActionedLeads(actioned);
      setAllLeads(all);
    } catch (err) {
      console.error('Error fetching leads for execution:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId]);

  useEffect(() => {
    fetchCampaignLeads();
  }, [fetchCampaignLeads]);

  // Actions handlers
  const handleGenerateOutreach = async (leadId: number) => {
    setGeneratingDraftId(leadId);
    try {
      const res = await api.executeAction(leadId, 'email');
      const emailRes = res.result?.email || res.result || {};
      setEmailSandbox(prev => ({
        ...prev,
        [leadId]: {
          subject: emailRes.subject || 'Strategic Partnership Proposal',
          body: emailRes.body || '',
          isMock: emailRes.is_mock
        }
      }));
    } catch (err) {
      console.error('Failed to generate email:', err);
    } finally {
      setGeneratingDraftId(null);
    }
  };

  const handleSendEmail = async (leadId: number) => {
    setSendingEmailId(leadId);
    // Simulate sending email
    await new Promise(resolve => setTimeout(resolve, 1000));
    setEmailSandbox(prev => ({ ...prev, [leadId]: null }));
    await fetchCampaignLeads();
    setSendingEmailId(null);
  };

  const handleSyncCrmTask = async (leadId: number) => {
    setSyncingCrmId(leadId);
    try {
      await api.executeAction(leadId, 'crm_task');
      await fetchCampaignLeads();
    } catch (err) {
      console.error('Failed to sync CRM task:', err);
    } finally {
      setSyncingCrmId(null);
    }
  };

  const handleExportCSV = async () => {
    if (!selectedCampaignId) return;
    setExporting(true);
    try {
      const exportUrl = api.getExportUrl(selectedCampaignId);
      
      // Perform simple client side anchor download
      const response = await fetch(exportUrl);
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = `leads_campaign_${selectedCampaignId}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('CSV Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  const toggleLeadAccordion = (leadId: number) => {
    setExpandedApprovedLeads(prev => ({ ...prev, [leadId]: !prev[leadId] }));
  };

  const getPriorityLabel = (score: number) => {
    if (score >= 70) return { label: '🔴 HIGH', border: 'border-l-red-500', pill: 'bg-red-500/10 border-red-500/25 text-red-400' };
    if (score >= 45) return { label: '🟡 MEDIUM', border: 'border-l-amber-500', pill: 'bg-amber-500/10 border-amber-500/25 text-amber-400' };
    return { label: '🔵 LOW', border: 'border-l-blue-500', pill: 'bg-blue-500/10 border-blue-500/25 text-blue-400' };
  };

  const combinedActionLeads = [...approvedLeads, ...actionedLeads];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display text-slate-100 flex items-center gap-2">
            🚀 Outreach Execution Hub
          </h2>
          <p className="text-slate-400 text-sm">
            Launch verified templates, synchronize sales CRM triggers, and extract CSV spreadsheets
          </p>
        </div>

        <select
          value={selectedCampaignId || ''}
          onChange={(e) => setSelectedCampaignId(Number(e.target.value))}
          className="bg-[#0f1524] border border-slate-800 text-slate-200 text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-indigo-500 transition-colors max-w-sm w-full sm:w-auto"
        >
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              📁 {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Tab Selectors */}
      <div className="border-b border-slate-800">
        <div className="flex gap-6 text-sm">
          {[
            { id: 'email', label: '📧 Email Outreach' },
            { id: 'crm', label: '📋 CRM Tasks' },
            { id: 'export', label: '📊 Export & Summary' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`pb-4 px-1 font-bold transition-all relative ${
                activeSubTab === tab.id
                  ? 'text-indigo-400 font-extrabold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
              {activeSubTab === tab.id && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-500 rounded-full animate-pulse"></div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content panels */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
            <Loader2 className="animate-spin text-indigo-500" size={32} />
            <span className="text-sm">Loading execution pipeline...</span>
          </div>
        ) : (
          <>
            {/* EMAIL TAB */}
            {activeSubTab === 'email' && (
              <div className="space-y-4">
                <h3 className="text-md font-bold font-display text-slate-200">
                  Approved Leads — Email Outreach
                </h3>

                {approvedLeads.length > 0 ? (
                  approvedLeads.map((lead) => {
                    const contact = lead.contacts[0] || { name: 'Decision Maker', email: 'contact@domain.com', title: 'Executive' };
                    const isExpanded = expandedApprovedLeads[lead.id];
                    const emailData = emailSandbox[lead.id];
                    const isGenerating = generatingDraftId === lead.id;

                    return (
                      <div
                        key={lead.id}
                        className="bg-slate-900/30 border border-slate-800/80 rounded-xl p-4 transition-colors"
                      >
                        <div className="flex justify-between items-center flex-wrap gap-4">
                          <div>
                            <button
                              onClick={() => toggleLeadAccordion(lead.id)}
                              className="font-bold text-sm text-slate-200 flex items-center gap-1.5 hover:text-indigo-400 text-left focus:outline-none"
                            >
                              📁 {lead.company_name} — {lead.match_score.toFixed(0)}/100 Match
                              {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                            </button>
                            <div className="text-xs text-slate-400 mt-1">
                              <strong>Prospect:</strong> {contact.name} ({contact.title}) | 📬{' '}
                              <code className="bg-slate-900 border border-slate-850 px-1 py-0.5 rounded text-indigo-400">
                                {contact.email}
                              </code>
                            </div>
                          </div>

                          <button
                            onClick={() => handleGenerateOutreach(lead.id)}
                            disabled={isGenerating || !!emailData}
                            className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {isGenerating ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Mail size={12} />
                            )}
                            Generate Personalized Outreach Draft
                          </button>
                        </div>

                        {/* Expandable info card */}
                        {isExpanded && lead.enriched_data?.description && (
                          <div className="mt-3 bg-slate-900/60 border border-slate-850 p-3 rounded-lg text-xs text-slate-400">
                            <strong>About company:</strong> {lead.enriched_data.description}
                          </div>
                        )}

                        {/* Email sandbox editor mock client inside cards */}
                        {emailData && (
                          <div className="bg-[#0b0f19] border border-slate-800 rounded-xl p-4 mt-4 space-y-4">
                            <div className="border-b border-slate-800 pb-2 flex justify-between items-center">
                              <span className="text-xs font-bold font-display text-slate-350 flex items-center gap-1">
                                ✉️ Outreach Email Mockup Sandbox
                              </span>
                              {emailData.isMock && (
                                <span className="bg-amber-500/20 text-amber-400 border border-amber-500/20 text-[9px] px-1.5 py-0.5 rounded font-extrabold uppercase">
                                  Mock
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-slate-400 space-y-1 font-medium bg-slate-900/30 p-3 rounded-lg border border-slate-850/60">
                              <div>
                                <strong>To:</strong> {contact.name} &lt;{contact.email}&gt;
                              </div>
                              <div>
                                <strong>Subject:</strong> {emailData.subject}
                              </div>
                            </div>

                            <div className="space-y-3">
                              <div>
                                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
                                  Template Presets
                                </span>
                                <select 
                                  className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 mb-2"
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val && emailTemplates[val]) {
                                      const body = emailTemplates[val]
                                        .replace(/\[Name\]/g, contact.name.split(' ')[0] || 'there')
                                        .replace(/\[Company\]/g, lead.company_name);
                                      setEmailSandbox(prev => ({
                                        ...prev,
                                        [lead.id]: { ...prev[lead.id]!, body }
                                      }));
                                    }
                                  }}
                                >
                                  <option value="">-- Apply a Template Preset --</option>
                                  {Object.keys(emailTemplates).map(tmpl => (
                                    <option key={tmpl} value={tmpl}>{tmpl}</option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-1">
                                  Subject Line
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
                                  Email content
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
                                onClick={() => handleSendEmail(lead.id)}
                                disabled={sendingEmailId === lead.id}
                                className="bg-indigo-500 hover:bg-indigo-600 text-slate-100 px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all"
                              >
                                {sendingEmailId === lead.id ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <Send size={12} />
                                )}
                                Send Email (Mock)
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
                      </div>
                    );
                  })
                ) : (
                  <div className="bg-slate-900/20 border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
                    No approved leads remaining in draft state. Go to the Leads tab and verify validated prospects!
                  </div>
                )}
              </div>
            )}

            {/* CRM KANBAN BOARD */}
            {activeSubTab === 'crm' && (
              <div className="space-y-4">
                <h3 className="text-md font-bold font-display text-slate-200">
                  CRM Task Pipeline
                </h3>

                {combinedActionLeads.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Columns headers: HIGH, MEDIUM, LOW */}
                    {['🔴 HIGH PRIORITY', '🟡 MEDIUM PRIORITY', '🔵 LOW PRIORITY'].map((priGroup, pIdx) => {
                      const leadsInGroup = combinedActionLeads.filter(lead => {
                        const score = lead.match_score;
                        if (pIdx === 0) return score >= 70;
                        if (pIdx === 1) return score >= 45 && score < 70;
                        return score < 45;
                      });

                      return (
                        <div key={pIdx} className="space-y-4 bg-slate-950/30 border border-slate-850/60 p-4 rounded-2xl flex flex-col min-h-[300px]">
                          <div className="flex justify-between items-center border-b border-slate-800 pb-2 mb-2">
                            <span className="text-xs font-bold text-slate-350 uppercase tracking-widest">
                              {priGroup}
                            </span>
                            <span className="bg-slate-900 border border-slate-800 text-[10px] font-extrabold text-slate-400 px-2 py-0.5 rounded-full">
                              {leadsInGroup.length}
                            </span>
                          </div>

                          <div className="flex-1 space-y-3 overflow-y-auto">
                            {leadsInGroup.map((lead) => {
                              const meta = getPriorityLabel(lead.match_score);
                              const isSyncing = syncingCrmId === lead.id;

                              return (
                                <div
                                  key={lead.id}
                                  className={`bg-slate-900/60 border border-slate-850 border-l-4 ${meta.border} rounded-xl p-4 hover:border-slate-750 transition-colors space-y-3`}
                                >
                                  <div className="flex justify-between items-start gap-2">
                                    <h4 className="font-bold text-xs text-slate-200 leading-snug">
                                      Follow up with {lead.company_name}
                                    </h4>
                                    <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                                      lead.status === 'actioned'
                                        ? 'bg-purple-500/10 border-purple-500/25 text-purple-400'
                                        : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                    }`}>
                                      {lead.status === 'actioned' ? 'Synced' : 'Pending'}
                                    </span>
                                  </div>

                                  <div className="text-[10.5px] text-slate-500 space-y-1">
                                    <div>👤 Assigned: Sales Team</div>
                                    <div>📅 Due: Next Week</div>
                                    <div>🌐 Domain: {lead.domain}</div>
                                  </div>

                                  <button
                                    onClick={() => handleSyncCrmTask(lead.id)}
                                    disabled={isSyncing || lead.status === 'actioned'}
                                    className="w-full bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/30 text-indigo-400 font-bold py-1.5 rounded-lg text-[10.5px] flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                                  >
                                    {isSyncing ? (
                                      <Loader2 size={12} className="animate-spin" />
                                    ) : (
                                      <UserCheck size={11} />
                                    )}
                                    Sync Task to CRM Hub
                                  </button>
                                </div>
                              );
                            })}

                            {leadsInGroup.length === 0 && (
                              <div className="text-center text-slate-600 text-xs py-8 border border-dashed border-slate-900 rounded-xl">
                                No prospects in this priority index.
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-slate-900/20 border border-dashed border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
                    No leads synced for CRM task creation yet. Approve validated leads first!
                  </div>
                )}
              </div>
            )}

            {/* EXPORT AND DATA INDEX */}
            {activeSubTab === 'export' && (
              <div className="space-y-6">
                {/* Export CTA card */}
                <div className="bg-slate-900/30 border border-slate-800 p-6 rounded-2xl space-y-4">
                  <h3 className="text-md font-bold font-display text-slate-200">
                    📥 Lead Export Options
                  </h3>
                  <p className="text-slate-400 text-xs leading-relaxed max-w-2xl">
                    Generate and download a CSV table of your prospecting campaign's pipeline index.
                    This spreadsheet includes lead scores, contact names, verified email endpoints,
                    industry, employees, revenue, and funding states, structured for direct import
                    to Salesforce, HubSpot, or visual analytical databases.
                  </p>

                  <button
                    onClick={handleExportCSV}
                    disabled={exporting || allLeads.length === 0}
                    className="bg-indigo-500 hover:bg-indigo-600 text-slate-100 font-bold py-3 px-5 rounded-xl shadow-lg shadow-indigo-500/10 flex items-center justify-center gap-2 transition-all duration-350 disabled:opacity-50 disabled:cursor-not-allowed text-xs uppercase tracking-wider"
                  >
                    {exporting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Generating CSV Stream...
                      </>
                    ) : (
                      <>
                        <Download size={14} />
                        Prepare & Export All Leads as CSV
                      </>
                    )}
                  </button>
                </div>

                {/* Lead Index Table */}
                <div className="glass-panel rounded-2xl p-5 space-y-4">
                  <h4 className="text-sm font-bold font-display text-slate-350 flex items-center gap-1.5">
                    <FileText size={16} className="text-indigo-400" />
                    Prospect Pipeline Index ({allLeads.length})
                  </h4>

                  {allLeads.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left border-collapse text-[11.5px]">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-500 font-bold uppercase tracking-wider">
                            <th className="py-2.5 pr-4">Company</th>
                            <th className="py-2.5 px-4">Domain</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-4">Match Score</th>
                            <th className="py-2.5 px-4">Industry</th>
                            <th className="py-2.5 px-4">Employees</th>
                            <th className="py-2.5 pl-4">Funding</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/40 text-slate-300 font-medium">
                          {allLeads.map((lead) => {
                            const ed = lead.enriched_data;
                            return (
                              <tr key={lead.id} className="hover:bg-slate-900/20">
                                <td className="py-3 pr-4 font-bold text-slate-200">🏢 {lead.company_name}</td>
                                <td className="py-3 px-4 text-indigo-400">{lead.domain}</td>
                                <td className="py-3 px-4 uppercase text-[9px] font-black text-slate-400">
                                  <span className={`px-2 py-0.5 rounded border ${
                                    lead.status === 'actioned'
                                      ? 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                                      : lead.status === 'approved'
                                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-450'
                                      : lead.status === 'rejected'
                                      ? 'bg-red-500/10 border-red-500/20 text-red-400'
                                      : 'bg-slate-800 border-slate-750 text-slate-400'
                                  }`}>
                                    {lead.status}
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-extrabold">{lead.match_score}%</td>
                                <td className="py-3 px-4 text-slate-400">{ed?.industry || 'N/A'}</td>
                                <td className="py-3 px-4 text-slate-400">{ed?.employees || 'N/A'}</td>
                                <td className="py-3 pl-4 text-slate-400">{ed?.funding_stage || 'N/A'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="text-center text-slate-500 text-xs py-8">
                      No prospect data available in campaign.
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
