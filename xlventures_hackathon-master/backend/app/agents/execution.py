"""
Execution Agent — Handles approved lead actions: email, CRM tasks, CSV export.
"""

from __future__ import annotations

import csv
import io
import json
from typing import Any

from app.memory.sqlite_store import (
    create_action,
    get_lead,
    get_leads,
    log_activity,
    update_lead_status,
)
from app.models.schemas import ActionStatus, ActionType, LeadStatus
from app.tools.email_tool import generate_email, send_email


async def execute_action(lead_id: int, action_type: ActionType, params: dict[str, Any] = None) -> dict[str, Any]:
    """
    Execute an action on an approved lead.
    """
    lead = get_lead(lead_id)
    if not lead:
        return {"success": False, "error": "Lead not found"}

    params = params or {}

    log_activity("Execution Agent", f"Executing {action_type.value}",
                 f"Action on {lead.company_name}",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    if action_type == ActionType.EMAIL:
        return await _execute_email(lead, params)
    elif action_type == ActionType.CRM_TASK:
        return await _execute_crm_task(lead, params)
    elif action_type == ActionType.EXPORT_CSV:
        return await _execute_export(lead, params)
    else:
        return {"success": False, "error": f"Unknown action type: {action_type}"}


async def _execute_email(lead, params: dict) -> dict[str, Any]:
    """Generate and optionally send a personalized email."""
    # Pick the first contact or use params
    contact = lead.contacts[0] if lead.contacts else None
    contact_name = params.get("contact_name") or (contact.name if contact else "Decision Maker")
    contact_title = params.get("contact_title") or (contact.title if contact else "")
    contact_email = params.get("contact_email") or (contact.email if contact else "")

    company_desc = ""
    if lead.enriched_data:
        company_desc = lead.enriched_data.description

    trigger = params.get("trigger", "recent growth and funding developments")

    # Generate email
    email_data = await generate_email(
        contact_name=contact_name,
        contact_title=contact_title,
        company_name=lead.company_name,
        company_description=company_desc,
        trigger=trigger,
    )

    # If user provided edited content, use that instead
    if params.get("subject"):
        email_data["subject"] = params["subject"]
    if params.get("body"):
        email_data["body"] = params["body"]

    # Mock send
    send_result = await send_email(contact_email, email_data["subject"], email_data["body"])

    log_activity("Execution Agent", "Email generated",
                 f"Email for {contact_name} at {lead.company_name}",
                 campaign_id=lead.campaign_id, lead_id=lead.id)

    return {
        "success": True,
        "action_type": "email",
        "email": email_data,
        "send_result": send_result,
        "contact": {
            "name": contact_name,
            "title": contact_title,
            "email": contact_email,
        }
    }


async def _execute_crm_task(lead, params: dict) -> dict[str, Any]:
    """Create a mock CRM task."""
    task = {
        "title": f"Follow up with {lead.company_name}",
        "description": params.get("description",
                                  f"Review and reach out to {lead.company_name} "
                                  f"(Match score: {lead.match_score}/100)"),
        "priority": "high" if lead.match_score >= 80 else "medium",
        "due_date": "Next week",
        "assigned_to": params.get("assigned_to", "Sales Team"),
        "company": lead.company_name,
        "domain": lead.domain,
        "contacts": [{"name": c.name, "email": c.email, "title": c.title} for c in lead.contacts],
        "status": "created_mock",
        "message": "CRM task creation is mocked. In production, integrate with HubSpot/Salesforce.",
    }

    log_activity("Execution Agent", "CRM task created (mock)",
                 f"Task for {lead.company_name}: {task['title']}",
                 campaign_id=lead.campaign_id, lead_id=lead.id)

    return {
        "success": True,
        "action_type": "crm_task",
        "task": task,
    }


async def _execute_export(lead, params: dict) -> dict[str, Any]:
    """Export lead data as structured data (CSV generation happens in routes)."""
    export_data = {
        "company_name": lead.company_name,
        "domain": lead.domain,
        "match_score": lead.match_score,
        "status": lead.status.value,
    }

    if lead.enriched_data:
        export_data.update({
            "industry": lead.enriched_data.industry,
            "employees": lead.enriched_data.employees,
            "revenue": lead.enriched_data.revenue,
            "funding_stage": lead.enriched_data.funding_stage,
            "location": lead.enriched_data.location,
            "tech_stack": ", ".join(lead.enriched_data.tech_stack),
        })

    export_data["contacts"] = [
        {"name": c.name, "title": c.title, "email": c.email, "phone": c.phone}
        for c in lead.contacts
    ]

    log_activity("Execution Agent", "Data exported",
                 f"Exported {lead.company_name} data",
                 campaign_id=lead.campaign_id, lead_id=lead.id)

    return {
        "success": True,
        "action_type": "export_csv",
        "data": export_data,
    }
