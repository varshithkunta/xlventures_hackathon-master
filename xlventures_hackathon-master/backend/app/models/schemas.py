"""
Pydantic models and schemas for the Agentic AI B2B Prospecting Platform.
"""

from __future__ import annotations

import enum
from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


# ── Enums ──────────────────────────────────────────────────────────────────────

class LeadStatus(str, enum.Enum):
    DISCOVERED = "discovered"
    ENRICHED = "enriched"
    VALIDATED = "validated"
    APPROVED = "approved"
    REJECTED = "rejected"
    ACTIONED = "actioned"


class CampaignStatus(str, enum.Enum):
    ACTIVE = "active"
    PAUSED = "paused"
    COMPLETED = "completed"


class ActionType(str, enum.Enum):
    EMAIL = "email"
    CRM_TASK = "crm_task"
    EXPORT_CSV = "export_csv"


class ActionStatus(str, enum.Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class SeniorityLevel(str, enum.Enum):
    C_LEVEL = "c_level"
    VP = "vp"
    DIRECTOR = "director"
    MANAGER = "manager"
    INDIVIDUAL = "individual"


# ── ICP / Persona / Trigger sub-models ─────────────────────────────────────────

class ICP(BaseModel):
    """Ideal Customer Profile configuration."""
    industries: list[str] = Field(default_factory=list, description="Target industries")
    min_revenue: float = Field(default=1_000_000, description="Minimum revenue ($)")
    max_revenue: float = Field(default=1_000_000_000, description="Maximum revenue ($)")
    min_employees: int = Field(default=10, description="Minimum employees")
    max_employees: int = Field(default=10_000, description="Maximum employees")
    tech_stack: list[str] = Field(default_factory=list, description="Required tech stack")
    funding_stages: list[str] = Field(default_factory=list, description="Target funding stages")
    keywords: list[str] = Field(default_factory=list, description="Additional keywords")


class Persona(BaseModel):
    """Target persona definition."""
    title: str = Field(..., description="Job title to target")
    seniority: SeniorityLevel = Field(default=SeniorityLevel.DIRECTOR)
    department: str = Field(default="", description="Department name")


class Trigger(BaseModel):
    """Business trigger configuration."""
    keywords: list[str] = Field(default_factory=list, description="Trigger keywords")
    sources: list[str] = Field(default_factory=list, description="Sources to monitor")


# ── Campaign ───────────────────────────────────────────────────────────────────

class CampaignCreate(BaseModel):
    """Request schema to create a campaign."""
    name: str = Field(..., description="Campaign name")
    icp: ICP = Field(default_factory=ICP)
    personas: list[Persona] = Field(default_factory=list)
    triggers: list[Trigger] = Field(default_factory=list)


class CampaignResponse(BaseModel):
    """Campaign response schema."""
    id: int
    name: str
    icp: ICP
    personas: list[Persona]
    triggers: list[Trigger]
    status: CampaignStatus
    created_at: str
    lead_count: int = 0
    pending_approval: int = 0


# ── Lead ───────────────────────────────────────────────────────────────────────

class EnrichedData(BaseModel):
    """Enriched company data from APIs."""
    description: str = ""
    industry: str = ""
    revenue: Optional[float] = None
    employees: Optional[int] = None
    tech_stack: list[str] = Field(default_factory=list)
    funding_stage: str = ""
    funding_amount: Optional[float] = None
    founded_year: Optional[int] = None
    location: str = ""
    website: str = ""
    linkedin_url: str = ""
    is_mock: bool = False


class LeadResponse(BaseModel):
    """Lead response schema."""
    id: int
    campaign_id: int
    company_name: str
    domain: str
    status: LeadStatus
    match_score: float
    enriched_data: Optional[EnrichedData] = None
    contacts: list[ContactResponse] = Field(default_factory=list)
    created_at: str
    rejection_reason: Optional[str] = None


class LeadCreate(BaseModel):
    """Internal schema for creating a lead."""
    campaign_id: int
    company_name: str
    domain: str
    match_score: float = 0.0
    enriched_data: Optional[EnrichedData] = None


# ── Contact ────────────────────────────────────────────────────────────────────

class ContactResponse(BaseModel):
    """Contact response schema."""
    id: int
    lead_id: int
    name: str
    title: str
    email: str
    phone: str = ""
    linkedin_url: str = ""
    verified: bool = False
    is_mock: bool = False


class ContactCreate(BaseModel):
    """Internal schema for creating a contact."""
    lead_id: int
    name: str
    title: str
    email: str
    phone: str = ""
    linkedin_url: str = ""
    verified: bool = False
    is_mock: bool = False


# ── Action ─────────────────────────────────────────────────────────────────────

class ActionRequest(BaseModel):
    """Request to execute an action on a lead."""
    action_type: ActionType
    params: dict[str, Any] = Field(default_factory=dict)


class ActionResponse(BaseModel):
    """Action response schema."""
    id: int
    lead_id: int
    action_type: ActionType
    status: ActionStatus
    result: dict[str, Any] = Field(default_factory=dict)
    created_at: str


# ── Approval / Rejection ──────────────────────────────────────────────────────

class ApprovalRequest(BaseModel):
    """Request to approve a lead."""
    notes: str = ""


class RejectionRequest(BaseModel):
    """Request to reject a lead with feedback."""
    reason: str = Field(..., description="Reason for rejection")
    feedback: str = ""


# ── Dashboard ─────────────────────────────────────────────────────────────────

class DashboardStats(BaseModel):
    """Dashboard statistics."""
    total_leads: int = 0
    discovered: int = 0
    enriched: int = 0
    validated: int = 0
    approved: int = 0
    rejected: int = 0
    actioned: int = 0
    pending_approval: int = 0
    total_campaigns: int = 0
    total_actions: int = 0
    avg_match_score: float = 0.0


# ── Memory ────────────────────────────────────────────────────────────────────

class MemoryEntry(BaseModel):
    """Memory cache entry."""
    key: str
    value: dict[str, Any]
    timestamp: str


# ── Agent State (for LangGraph) ──────────────────────────────────────────────

class AgentState(BaseModel):
    """Shared state for the LangGraph agent pipeline."""
    campaign_id: int
    lead_ids: list[int] = Field(default_factory=list)
    current_step: str = "discovery"
    icp: Optional[ICP] = None
    personas: list[Persona] = Field(default_factory=list)
    triggers: list[Trigger] = Field(default_factory=list)
    discovered_companies: list[dict[str, Any]] = Field(default_factory=list)
    enriched_leads: list[dict[str, Any]] = Field(default_factory=list)
    validated_leads: list[dict[str, Any]] = Field(default_factory=list)
    approved_lead_ids: list[int] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    messages: list[str] = Field(default_factory=list)


# Fix forward reference
LeadResponse.model_rebuild()
