import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Loader2,
  FolderPlus,
  Sliders,
  Users,
  Activity,
  Globe,
  Briefcase,
  Play,
  CheckCircle,
  FileText,
  Key
} from 'lucide-react';
import { api } from '../api';
import type { Campaign, CampaignCreate, Persona } from '../api';

interface CampaignFormProps {
  campaigns: Campaign[];
  refreshCampaigns: () => Promise<void>;
}

export const CampaignForm: React.FC<CampaignFormProps> = ({
  campaigns,
  refreshCampaigns
}) => {
  // Form States
  const [name, setName] = useState('AI SaaS Series A Prospects');
  const [industries, setIndustries] = useState<string[]>(['AI / SaaS']);
  const [minRevenue, setMinRevenue] = useState(1000000);
  const [maxRevenue, setMaxRevenue] = useState(50000000);
  const [minEmployees, setMinEmployees] = useState(50);
  const [maxEmployees, setMaxEmployees] = useState(500);
  const [techStack, setTechStack] = useState<string[]>(['Python', 'React', 'AWS']);
  const [fundingStages, setFundingStages] = useState<string[]>(['Series A']);
  const [keywords, setKeywords] = useState('AI, machine learning, startup, funding');

  // Personas State
  const [personas, setPersonas] = useState<Persona[]>([
    { title: 'CTO', seniority: 'c_level', department: '' },
    { title: 'VP of Engineering', seniority: 'vp', department: '' },
    { title: 'Head of Product', seniority: 'director', department: '' }
  ]);

  // Triggers State
  const [triggerKeywords, setTriggerKeywords] = useState('funding, Series A, raised, launch, expansion, hiring');
  const [triggerSources, setTriggerSources] = useState<string[]>(['News', 'Crunchbase']);

  // Loading States
  const [submitting, setSubmitting] = useState(false);
  const [runningDiscoveryId, setRunningDiscoveryId] = useState<number | null>(null);
  const [discoveryLogs, setDiscoveryLogs] = useState<{ [id: number]: string[] }>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // System Status
  const [systemStatus, setSystemStatus] = useState<any>(null);

  useEffect(() => {
    api.getSystemStatus().then(setSystemStatus).catch(console.error);
  }, []);

  // Dropdown list options
  const industryOptions = [
    "AI / SaaS", "AI / Analytics", "AI / Cloud Infrastructure", "AI / Cybersecurity",
    "AI / FinTech", "AI / Healthcare", "AI / Developer Tools", "AI / HR Tech",
    "AI / Generative AI", "AI / DevOps", "AI / Operations", "AI / Business Intelligence"
  ];

  const techOptions = [
    "Python", "JavaScript", "TypeScript", "Go", "Rust", "React", "Vue.js",
    "FastAPI", "Django", "AWS", "GCP", "Docker", "PostgreSQL", "OpenAI", "LangChain"
  ];

  const fundingOptions = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Public"];
  const sourceOptions = ["News", "RSS", "Reddit", "LinkedIn", "Twitter", "Crunchbase"];
  const seniorityOptions = ["c_level", "vp", "director", "manager", "individual"];

  // Helper to add/remove elements from array lists
  const handleToggleOption = (item: string, list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    if (list.includes(item)) {
      setter(list.filter(i => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  // Add/Remove Personas
  const handleAddPersona = () => {
    setPersonas([...personas, { title: '', seniority: 'manager', department: '' }]);
  };

  const handleRemovePersona = (idx: number) => {
    setPersonas(personas.filter((_, i) => i !== idx));
  };

  const handlePersonaChange = (idx: number, field: keyof Persona, val: string) => {
    const updated = [...personas];
    updated[idx] = { ...updated[idx], [field]: val };
    setPersonas(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Please specify a Campaign Name');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    const keywordList = keywords.split(',').map(k => k.trim()).filter(Boolean);
    const triggerKwList = triggerKeywords.split(',').map(k => k.trim()).filter(Boolean);

    const payload: CampaignCreate = {
      name,
      icp: {
        industries,
        min_revenue: minRevenue,
        max_revenue: maxRevenue,
        min_employees: minEmployees,
        max_employees: maxEmployees,
        tech_stack: techStack,
        funding_stages: fundingStages,
        keywords: keywordList,
      },
      personas: personas.filter(p => p.title.trim()),
      triggers: [
        { keywords: triggerKwList, sources: triggerSources }
      ]
    };

    try {
      const result = await api.createCampaign(payload);
      setSuccessMsg(`Campaign "${result.name}" created successfully (ID: ${result.id})!`);
      await refreshCampaigns();

      // Reset form variables slightly or keep
      setName('AI SaaS Series A Prospects');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunDiscovery = async (campaignId: number) => {
    setRunningDiscoveryId(campaignId);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const result = await api.discoverLeads(campaignId);
      setDiscoveryLogs(prev => ({
        ...prev,
        [campaignId]: result.messages || [`Discovery complete! Found ${result.leads_discovered} prospects.`]
      }));
      setSuccessMsg(`Discovery complete! Discovered ${result.leads_discovered} leads.`);
      await refreshCampaigns();
    } catch (err: any) {
      setErrorMsg(err.message || 'Discovery run failed');
    } finally {
      setRunningDiscoveryId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold font-display text-slate-100 flex items-center gap-2">
          ⚙️ Campaign Orchestrator
        </h2>
        <p className="text-slate-400 text-sm">
          Set targets, configure search variables, and kick off the AI agent discovery workflow
        </p>
      </div>

      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-4 rounded-xl text-sm font-semibold flex items-center gap-2">
          <CheckCircle size={16} />
          {successMsg}
        </div>
      )}

      {systemStatus && (
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex flex-wrap gap-4 items-center">
          <div className="text-xs font-bold text-slate-400 flex items-center gap-1.5 mr-2">
            <Key size={14} className="text-indigo-400" />
            API Connections:
          </div>
          {[
            { label: 'OpenAI', loaded: systemStatus.openai_loaded },
            { label: 'SerpAPI', loaded: systemStatus.serpapi_loaded },
            { label: 'Hunter', loaded: systemStatus.hunter_loaded },
            { label: 'Clearbit', loaded: systemStatus.clearbit_loaded },
          ].map((keyItem, i) => (
            <div key={i} className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
              keyItem.loaded 
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' 
                : 'bg-slate-800/50 border-slate-700 text-slate-500'
            }`}>
              {keyItem.label}: {keyItem.loaded ? 'Loaded ✅' : 'Missing ❌'}
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 p-4 rounded-xl text-sm font-semibold flex items-center gap-2">
          <Trash2 size={16} />
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Campaign Creation Form (Col-span 2) */}
        <div className="lg:col-span-2 glass-panel rounded-2xl p-6">
          <h3 className="text-md font-bold font-display text-slate-200 mb-6 flex items-center gap-2 border-b border-slate-800 pb-3">
            <FolderPlus size={18} className="text-indigo-400" />
            Configure Prospecting Parameters
          </h3>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Campaign Name */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Campaign Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. AI DevTools Series A"
                className="w-full bg-[#0f1524] border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none transition-colors"
                required
              />
            </div>

            {/* ICP Parameters */}
            <div className="space-y-4">
              <h4 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                <Sliders size={16} className="text-indigo-400" />
                Ideal Customer Profile (ICP)
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Industries */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Target Industries
                  </label>
                  <div className="bg-[#0f1524] border border-slate-800/80 rounded-xl p-3 max-h-36 overflow-y-auto space-y-1.5 scrollbar-thin">
                    {industryOptions.map((ind) => (
                      <label key={ind} className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={industries.includes(ind)}
                          onChange={() => handleToggleOption(ind, industries, setIndustries)}
                          className="rounded border-slate-800 bg-slate-900 text-indigo-500 focus:ring-0 focus:outline-none w-3.5 h-3.5 cursor-pointer"
                        />
                        {ind}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Tech Stack */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Tech Stack (Any Match)
                  </label>
                  <div className="bg-[#0f1524] border border-slate-800/80 rounded-xl p-3 max-h-36 overflow-y-auto space-y-1.5 scrollbar-thin">
                    {techOptions.map((tech) => (
                      <label key={tech} className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={techStack.includes(tech)}
                          onChange={() => handleToggleOption(tech, techStack, setTechStack)}
                          className="rounded border-slate-800 bg-slate-900 text-indigo-500 focus:ring-0 focus:outline-none w-3.5 h-3.5 cursor-pointer"
                        />
                        {tech}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sliders Range */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Revenue Range */}
                <div className="bg-[#0f1524]/40 border border-slate-800/60 rounded-xl p-4 space-y-2">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Revenue Range ($)
                  </span>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <span className="text-[10px] text-slate-500">Min Revenue</span>
                      <input
                        type="number"
                        value={minRevenue}
                        onChange={(e) => setMinRevenue(Number(e.target.value))}
                        className="w-full bg-slate-900/60 border border-slate-850 rounded-lg p-2 text-xs text-slate-200 mt-1"
                      />
                    </div>
                    <div className="flex-1">
                      <span className="text-[10px] text-slate-500">Max Revenue</span>
                      <input
                        type="number"
                        value={maxRevenue}
                        onChange={(e) => setMaxRevenue(Number(e.target.value))}
                        className="w-full bg-slate-900/60 border border-slate-850 rounded-lg p-2 text-xs text-slate-200 mt-1"
                      />
                    </div>
                  </div>
                </div>

                {/* Employee Range */}
                <div className="bg-[#0f1524]/40 border border-slate-800/60 rounded-xl p-4 space-y-2">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Employee Count Range
                  </span>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <span className="text-[10px] text-slate-500">Min Employees</span>
                      <input
                        type="number"
                        value={minEmployees}
                        onChange={(e) => setMinEmployees(Number(e.target.value))}
                        className="w-full bg-slate-900/60 border border-slate-850 rounded-lg p-2 text-xs text-slate-200 mt-1"
                      />
                    </div>
                    <div className="flex-1">
                      <span className="text-[10px] text-slate-500">Max Employees</span>
                      <input
                        type="number"
                        value={maxEmployees}
                        onChange={(e) => setMaxEmployees(Number(e.target.value))}
                        className="w-full bg-slate-900/60 border border-slate-850 rounded-lg p-2 text-xs text-slate-200 mt-1"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Funding Stage options */}
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Target Funding Stages
                </label>
                <div className="flex flex-wrap gap-4 bg-[#0f1524]/40 border border-slate-800/60 rounded-xl p-3">
                  {fundingOptions.map(stage => (
                    <label key={stage} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={fundingStages.includes(stage)}
                        onChange={() => handleToggleOption(stage, fundingStages, setFundingStages)}
                        className="rounded border-slate-800 bg-slate-900 text-indigo-500 focus:ring-0 focus:outline-none w-3.5 h-3.5 cursor-pointer"
                      />
                      {stage}
                    </label>
                  ))}
                </div>
              </div>

              {/* Keywords */}
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                  ICP Search Keywords (Comma-Separated)
                </label>
                <input
                  type="text"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="e.g. AI, automation, intelligence"
                  className="w-full bg-[#0f1524] border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-xs text-slate-350 focus:outline-none"
                />
              </div>
            </div>

            {/* Target Personas */}
            <div className="space-y-4 border-t border-slate-800/50 pt-5">
              <div className="flex justify-between items-center">
                <h4 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                  <Users size={16} className="text-indigo-400" />
                  Target Personas
                </h4>
                <button
                  type="button"
                  onClick={handleAddPersona}
                  className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-bold bg-indigo-500/10 px-2.5 py-1.5 rounded-lg border border-indigo-500/20 hover:bg-indigo-500/20 transition-all duration-200"
                >
                  <Plus size={14} /> Add Title
                </button>
              </div>

              <div className="space-y-3">
                {personas.map((pers, idx) => (
                  <div key={idx} className="flex gap-3 items-center bg-[#0f1524]/40 border border-slate-800/40 p-3 rounded-xl">
                    <div className="flex-1">
                      <input
                        type="text"
                        placeholder="Job Title (e.g. VP Sales)"
                        value={pers.title}
                        onChange={(e) => handlePersonaChange(idx, 'title', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="w-40">
                      <select
                        value={pers.seniority}
                        onChange={(e) => handlePersonaChange(idx, 'seniority', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg p-2 text-xs text-slate-250 focus:outline-none cursor-pointer"
                      >
                        {seniorityOptions.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePersona(idx)}
                      className="text-red-400 hover:text-red-300 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Business Triggers */}
            <div className="space-y-4 border-t border-slate-800/50 pt-5">
              <h4 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                <Activity size={16} className="text-indigo-400" />
                ⚡ Business Triggers & Sources
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Trigger Keywords (Comma-Separated)
                  </label>
                  <input
                    type="text"
                    value={triggerKeywords}
                    onChange={(e) => setTriggerKeywords(e.target.value)}
                    placeholder="e.g. raised, launch, funding"
                    className="w-full bg-[#0f1524] border border-slate-800 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-xs text-slate-350 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Monitor Sources
                  </label>
                  <div className="bg-[#0f1524]/40 border border-slate-800/60 rounded-xl p-2.5 max-h-[70px] overflow-y-auto space-y-1.5 scrollbar-thin">
                    {sourceOptions.map(src => (
                      <label key={src} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={triggerSources.includes(src)}
                          onChange={() => handleToggleOption(src, triggerSources, setTriggerSources)}
                          className="rounded border-slate-800 bg-slate-900 text-indigo-500 focus:ring-0 focus:outline-none w-3.5 h-3.5 cursor-pointer"
                        />
                        {src}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-slate-100 font-bold py-3 px-4 rounded-xl shadow-lg shadow-indigo-500/10 flex items-center justify-center gap-2 transition-all duration-300"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Creating Campaign Agent...
                </>
              ) : (
                <>
                  <Briefcase size={16} />
                  Create Prospecting Campaign
                </>
              )}
            </button>
          </form>
        </div>

        {/* Existing active campaigns (Col-span 1) */}
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-md font-bold font-display text-slate-200 mb-5 flex items-center gap-2 border-b border-slate-800 pb-3">
              <Globe size={18} className="text-indigo-400" />
              Active Campaigns
            </h3>

            {campaigns.length > 0 ? (
              <div className="space-y-4">
                {campaigns.map((c) => {
                  const isRunning = runningDiscoveryId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="bg-slate-900/40 border border-slate-800/80 rounded-xl p-4 hover:border-slate-700/80 transition-all duration-300 space-y-4"
                    >
                      <div className="flex justify-between items-start">
                        <div className="font-bold text-sm text-slate-200 flex items-center gap-1.5">
                          <FileText size={14} className="text-indigo-400" />
                          {c.name}
                        </div>
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${c.status === 'active'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : 'bg-slate-800 border-slate-750 text-slate-400'
                          }`}>
                          {c.status}
                        </span>
                      </div>

                      {/* Small stats inside cards */}
                      <div className="grid grid-cols-2 gap-2 text-center text-xs">
                        <div className="bg-[#0b0e17] rounded-lg p-2 border border-slate-800/40">
                          <div className="text-indigo-400 font-bold text-sm">{c.lead_count || 0}</div>
                          <div className="text-[10px] text-slate-500">Leads Found</div>
                        </div>
                        <div className="bg-[#0b0e17] rounded-lg p-2 border border-slate-800/40">
                          <div className="text-amber-500 font-bold text-sm">{c.pending_approval || 0}</div>
                          <div className="text-[10px] text-slate-500">Pending HITL</div>
                        </div>
                      </div>

                      {/* ICP summary info */}
                      <div className="text-[10.5px] text-slate-400 space-y-1 bg-slate-900/20 p-2 rounded-lg leading-normal">
                        <div>
                          <strong>ICP:</strong> {c.icp.industries.slice(0, 2).join(', ')}
                        </div>
                        <div>
                          <strong>Funding:</strong> {c.icp.funding_stages.join(', ')}
                        </div>
                        <div>
                          <strong>Company size:</strong> {c.icp.min_employees}-{c.icp.max_employees} emp
                        </div>
                      </div>

                      {/* Discovery Action Button */}
                      <button
                        onClick={() => handleRunDiscovery(c.id)}
                        disabled={isRunning}
                        className="w-full bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/25 font-bold py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {isRunning ? (
                          <>
                            <Loader2 size={13} className="animate-spin text-indigo-400" />
                            Agents Querying SerpAPI...
                          </>
                        ) : (
                          <>
                            <Play size={11} className="fill-indigo-400" />
                            Run Discovery Agent
                          </>
                        )}
                      </button>

                      {/* Discovery inline reports */}
                      {discoveryLogs[c.id] && (
                        <div className="mt-2 bg-[#090d16] border border-slate-800/50 rounded-lg p-2.5 text-[10px] space-y-1 font-mono text-slate-400 max-h-36 overflow-y-auto scrollbar-thin">
                          <div className="font-bold text-slate-300 border-b border-slate-800/60 pb-1 mb-1">
                            Discovery Agent Logs:
                          </div>
                          {discoveryLogs[c.id].map((logMsg, lIdx) => (
                            <div key={lIdx} className="leading-relaxed">
                              &gt; {logMsg}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center text-slate-500 text-xs py-8 border border-dashed border-slate-800 rounded-xl">
                No active campaigns created yet. Build your first campaign using the configurations form on the left.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
