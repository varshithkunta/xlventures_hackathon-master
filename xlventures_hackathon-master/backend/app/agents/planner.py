"""
Planner Agent — LangGraph StateGraph orchestrator.
Routes the pipeline: discovery → enrichment → validation → HITL → execution.

Uses a simplified StateGraph pattern that works with or without langgraph installed.
"""

from __future__ import annotations

import asyncio
from typing import Any, TypedDict

from app.agents.discovery import discover_companies
from app.agents.enrichment import enrich_lead as enrich_lead_agent
from app.agents.execution import execute_action as exec_action
from app.agents.validation import validate_lead as validate_lead_agent
from app.memory.sqlite_store import (
    get_campaign,
    get_lead,
    get_leads,
    log_activity,
    update_lead_status,
)
from app.models.schemas import ActionType, LeadStatus


# ── State Definition ───────────────────────────────────────────────────────────

class PipelineState(TypedDict, total=False):
    """Shared state passed through the agent pipeline."""
    campaign_id: int
    lead_ids: list[int]
    current_step: str
    messages: list[str]
    errors: list[str]
    results: dict[str, Any]


# ── Pipeline Node Functions ────────────────────────────────────────────────────

async def _discovery_node(state: PipelineState) -> PipelineState:
    """Discovery node: Find companies matching ICP."""
    campaign_id = state["campaign_id"]
    log_activity("Planner", "Pipeline step", "Running discovery...", campaign_id=campaign_id)

    result = await discover_companies(campaign_id)

    state["lead_ids"] = result.get("lead_ids", [])
    state["messages"].extend(result.get("messages", []))
    state["current_step"] = "enrichment"
    state["results"]["discovery"] = {
        "total_found": result.get("total_found", 0),
        "lead_ids": result.get("lead_ids", []),
    }
    return state


async def _enrichment_node(state: PipelineState) -> PipelineState:
    """Enrichment node: Enrich all discovered leads."""
    campaign_id = state["campaign_id"]
    lead_ids = state.get("lead_ids", [])
    log_activity("Planner", "Pipeline step",
                 f"Enriching {len(lead_ids)} leads...", campaign_id=campaign_id)

    enriched_count = 0
    for lead_id in lead_ids:
        result = await enrich_lead_agent(lead_id)
        if result.get("success"):
            enriched_count += 1
        state["messages"].extend(result.get("messages", []))
        state["errors"].extend(result.get("errors", []))

    state["current_step"] = "validation"
    state["results"]["enrichment"] = {"enriched": enriched_count, "total": len(lead_ids)}
    return state


async def _validation_node(state: PipelineState) -> PipelineState:
    """Validation node: Score and validate all enriched leads."""
    campaign_id = state["campaign_id"]
    lead_ids = state.get("lead_ids", [])
    log_activity("Planner", "Pipeline step",
                 f"Validating {len(lead_ids)} leads...", campaign_id=campaign_id)

    validated = 0
    rejected = 0
    for lead_id in lead_ids:
        result = await validate_lead_agent(lead_id)
        if result.get("status") == "validated":
            validated += 1
        elif result.get("status") == "rejected":
            rejected += 1

    state["current_step"] = "hitl"
    state["results"]["validation"] = {
        "validated": validated,
        "rejected": rejected,
        "total": len(lead_ids),
    }
    state["messages"].append(
        f"📊 Validation complete: {validated} validated, {rejected} rejected out of {len(lead_ids)}"
    )
    return state


async def _hitl_node(state: PipelineState) -> PipelineState:
    """
    Human-in-the-loop node: Pauses pipeline for human review.
    Leads with status 'validated' are pending approval in the UI.
    """
    campaign_id = state["campaign_id"]
    leads = get_leads(campaign_id, status="validated")
    pending_count = len(leads)

    log_activity("Planner", "HITL checkpoint",
                 f"⏸️ {pending_count} leads pending human approval",
                 campaign_id=campaign_id)

    state["current_step"] = "awaiting_approval"
    state["results"]["hitl"] = {
        "pending_approval": pending_count,
        "message": f"{pending_count} leads are pending your review and approval",
    }
    state["messages"].append(
        f"⏸️ Pipeline paused: {pending_count} leads awaiting your approval"
    )
    return state


from langgraph.graph import StateGraph, START, END

# ── LangGraph Workflow Definition ──────────────────────────────────────────────

workflow = StateGraph(PipelineState)

# Add nodes
workflow.add_node("discovery", _discovery_node)
workflow.add_node("enrichment", _enrichment_node)
workflow.add_node("validation", _validation_node)
workflow.add_node("hitl", _hitl_node)

# Add edges
workflow.add_edge(START, "discovery")

# Conditional routing after discovery node
def _route_after_discovery(state: PipelineState) -> str:
    if state.get("lead_ids"):
        return "enrichment"
    return END

workflow.add_conditional_edges(
    "discovery",
    _route_after_discovery,
    {
        "enrichment": "enrichment",
        END: END
    }
)

workflow.add_edge("enrichment", "validation")
workflow.add_edge("validation", "hitl")
workflow.add_edge("hitl", END)

# Compile graph
pipeline_graph = workflow.compile()


# ── Pipeline Runner ────────────────────────────────────────────────────────────

async def run_discovery_pipeline(campaign_id: int) -> dict[str, Any]:
    """
    Run the full discovery pipeline using LangGraph: discover → enrich → validate → HITL pause.
    """
    campaign = get_campaign(campaign_id)
    if not campaign:
        return {"messages": ["Campaign not found"], "errors": ["Campaign not found"]}

    log_activity("Planner", "Pipeline started",
                 f"Starting discovery pipeline for campaign '{campaign.name}'",
                 campaign_id=campaign_id)

    state: PipelineState = {
        "campaign_id": campaign_id,
        "lead_ids": [],
        "current_step": "discovery",
        "messages": [],
        "errors": [],
        "results": {},
    }

    try:
        # Run pipeline using LangGraph compiled graph
        state = await pipeline_graph.ainvoke(state)

        # If no companies discovered, add warning message
        if not state.get("lead_ids"):
            state["messages"].append("⚠️ No companies discovered. Try adjusting your ICP or triggers.")

        log_activity("Planner", "Pipeline completed",
                     f"Pipeline finished: {len(state.get('lead_ids', []))} leads processed",
                     campaign_id=campaign_id)

    except Exception as e:
        state["errors"].append(f"Pipeline error: {str(e)}")
        log_activity("Planner", "Pipeline error", str(e), campaign_id=campaign_id)

    return {
        "lead_ids": state["lead_ids"],
        "messages": state["messages"],
        "errors": state["errors"],
        "results": state["results"],
        "current_step": state["current_step"],
    }


async def run_enrichment_pipeline(lead_id: int) -> dict[str, Any]:
    """
    Run enrichment + validation on a single lead.
    """
    lead = get_lead(lead_id)
    if not lead:
        return {"success": False, "errors": ["Lead not found"]}

    log_activity("Planner", "Enrichment pipeline",
                 f"Running enrichment for {lead.company_name}",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    # Enrich
    enrich_result = await enrich_lead_agent(lead_id)

    # Validate
    validate_result = await validate_lead_agent(lead_id)

    return {
        "success": True,
        "enrichment": enrich_result,
        "validation": validate_result,
    }


async def run_action_pipeline(lead_id: int, action_type: ActionType,
                               params: dict[str, Any] = None) -> dict[str, Any]:
    """
    Run an action on an approved lead.
    """
    lead = get_lead(lead_id)
    if not lead:
        return {"success": False, "error": "Lead not found"}

    log_activity("Planner", "Action pipeline",
                 f"Executing {action_type.value} for {lead.company_name}",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    result = await exec_action(lead_id, action_type, params or {})
    return result
