export interface ICP {
  industries: string[];
  min_revenue: number;
  max_revenue: number;
  min_employees: number;
  max_employees: number;
  tech_stack: string[];
  funding_stages: string[];
  keywords: string[];
}

export interface Persona {
  title: string;
  seniority: string;
  department: string;
}

export interface Trigger {
  keywords: string[];
  sources: string[];
}

export interface Campaign {
  id: number;
  name: string;
  icp: ICP;
  personas: Persona[];
  triggers: Trigger[];
  status: string;
  created_at: string;
  lead_count?: number;
  pending_approval?: number;
}

export interface CampaignCreate {
  name: string;
  icp: ICP;
  personas: Persona[];
  triggers: Trigger[];
}

export interface EnrichedData {
  industry?: string;
  employees?: number;
  revenue?: number;
  funding_stage?: string;
  tech_stack?: string[];
  description?: string;
  is_mock?: boolean;
}

export interface Contact {
  id: number;
  lead_id: number;
  name: string;
  title: string;
  email: string;
  phone: string;
  linkedin_url?: string;
  verified?: boolean;
}

export interface Lead {
  id: number;
  campaign_id: number;
  company_name: string;
  domain: string;
  status: 'discovered' | 'enriched' | 'validated' | 'approved' | 'rejected' | 'actioned';
  match_score: number;
  enriched_data: EnrichedData | null;
  contacts: Contact[];
  rejection_reason?: string | null;
  created_at: string;
}

export interface DashboardStats {
  total_campaigns: number;
  total_leads: number;
  discovered: number;
  enriched: number;
  validated: number;
  pending_approval: number;
  approved: number;
  rejected: number;
  actioned: number;
  avg_match_score: number;
  total_actions: number;
}

export interface ActivityLog {
  id: number;
  campaign_id?: number | null;
  lead_id?: number | null;
  agent_name: string;
  action: string;
  details?: string | null;
  created_at: string;
}

// Dynamically target the backend API based on frontend access URL
const BASE_URL = `http://${window.location.hostname}:8000/api`;

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`API Error (${response.status}): ${text || response.statusText}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  // Campaign endpoints
  async listCampaigns(): Promise<Campaign[]> {
    return request<Campaign[]>('/campaigns');
  },

  async getCampaign(id: number): Promise<Campaign> {
    return request<Campaign>(`/campaigns/${id}`);
  },

  async createCampaign(campaign: CampaignCreate): Promise<Campaign> {
    return request<Campaign>('/campaigns', {
      method: 'POST',
      body: JSON.stringify(campaign),
    });
  },

  async discoverLeads(campaignId: number): Promise<{
    status: string;
    leads_discovered: number;
    messages: string[];
  }> {
    return request<{
      status: string;
      leads_discovered: number;
      messages: string[];
    }>(`/campaigns/${campaignId}/discover`, {
      method: 'POST',
    });
  },

  // Lead endpoints
  async getLeads(campaignId: number, status?: string): Promise<Lead[]> {
    const query = status ? `?status=${status}` : '';
    return request<Lead[]>(`/leads/${campaignId}${query}`);
  },

  async getLead(leadId: number): Promise<Lead> {
    return request<Lead>(`/lead/${leadId}`);
  },

  async enrichLead(leadId: number): Promise<Lead> {
    return request<Lead>(`/leads/${leadId}/enrich`, {
      method: 'POST',
    });
  },

  async approveLead(leadId: number): Promise<Lead> {
    return request<Lead>(`/leads/${leadId}/approve`, {
      method: 'POST',
    });
  },

  async rejectLead(leadId: number, reason: string, feedback: string = ''): Promise<Lead> {
    return request<Lead>(`/leads/${leadId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason, feedback }),
    });
  },

  // Action endpoints
  async executeAction(leadId: number, actionType: 'email' | 'crm_task', params: any = {}): Promise<any> {
    return request<any>(`/leads/${leadId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action_type: actionType, params }),
    });
  },

  // Export URL helper
  getExportUrl(campaignId: number): string {
    return `${BASE_URL}/leads/${campaignId}/export`;
  },

  // Dashboard endpoints
  async getDashboardStats(campaignId?: number): Promise<DashboardStats> {
    const query = campaignId ? `?campaign_id=${campaignId}` : '';
    return request<DashboardStats>(`/dashboard/stats${query}`);
  },

  // Activity log endpoints
  async getActivityLog(campaignId?: number, limit: number = 50): Promise<ActivityLog[]> {
    const params = new URLSearchParams();
    if (campaignId) params.append('campaign_id', campaignId.toString());
    params.append('limit', limit.toString());
    return request<ActivityLog[]>(`/activity?${params.toString()}`);
  },

  // System endpoints
  async getSystemStatus(): Promise<{
    openai_loaded: boolean;
    grok_loaded: boolean;
    serpapi_loaded: boolean;
    hunter_loaded: boolean;
    clearbit_loaded: boolean;
  }> {
    return request<{
      openai_loaded: boolean;
      grok_loaded: boolean;
      serpapi_loaded: boolean;
      hunter_loaded: boolean;
      clearbit_loaded: boolean;
    }>('/system/status');
  },
};
