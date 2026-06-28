"""
Enrichment Agent — Enriches leads with company data and contacts.
"""

from __future__ import annotations

import json
from typing import Any

from app.memory.sqlite_store import (
    create_contact,
    get_campaign,
    get_lead,
    log_activity,
    update_lead_enriched_data,
)
from app.models.schemas import EnrichedData
from app.tools.clearbit_tool import enrich_company
from app.tools.hunter_tool import find_contacts


async def enrich_lead(lead_id: int) -> dict[str, Any]:
    """
    Enrich a lead with company data and contacts.
    """
    lead = get_lead(lead_id)
    if not lead:
        return {"success": False, "message": "Lead not found", "errors": [f"Lead {lead_id} not found"]}

    campaign = get_campaign(lead.campaign_id)
    personas = [p.model_dump() for p in campaign.personas] if campaign else []

    log_activity("Enrichment Agent", "Starting enrichment",
                 f"Enriching {lead.company_name} ({lead.domain})",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    messages = []
    errors = []

    # Step 1: Enrich company data
    try:
        enriched_data = await enrich_company(lead.domain)
        update_lead_enriched_data(lead_id, enriched_data)
        mock_label = " [MOCK]" if enriched_data.is_mock else ""
        messages.append(f"✅ Company enriched: {enriched_data.employees} employees, "
                       f"{enriched_data.industry}{mock_label}")

        log_activity("Enrichment Agent", "Company enriched",
                     f"{lead.company_name}: {enriched_data.employees} employees, "
                     f"${enriched_data.revenue or 'N/A'} revenue{mock_label}",
                     campaign_id=lead.campaign_id, lead_id=lead_id)

    except Exception as e:
        error_msg = f"Company enrichment failed: {str(e)}"
        errors.append(error_msg)
        log_activity("Enrichment Agent", "Enrichment error", error_msg,
                     campaign_id=lead.campaign_id, lead_id=lead_id)

    # Step 2: Find contacts
    try:
        contacts = await find_contacts(lead.domain, lead_id, personas)
        for contact in contacts:
            create_contact(contact)

        mock_label = " [MOCK]" if contacts and contacts[0].is_mock else ""
        messages.append(f"✅ Found {len(contacts)} contacts{mock_label}")

        log_activity("Enrichment Agent", "Contacts found",
                     f"Found {len(contacts)} contacts at {lead.company_name}{mock_label}",
                     campaign_id=lead.campaign_id, lead_id=lead_id)

    except Exception as e:
        error_msg = f"Contact search failed: {str(e)}"
        errors.append(error_msg)
        log_activity("Enrichment Agent", "Contact search error", error_msg,
                     campaign_id=lead.campaign_id, lead_id=lead_id)

    log_activity("Enrichment Agent", "Enrichment complete",
                 f"Enriched {lead.company_name}: {len(messages)} successes, {len(errors)} errors",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    return {
        "success": len(errors) == 0,
        "lead_id": lead_id,
        "messages": messages,
        "errors": errors,
    }


async def batch_enrich(lead_ids: list[int]) -> dict[str, Any]:
    """Enrich multiple leads."""
    results = []
    for lead_id in lead_ids:
        result = await enrich_lead(lead_id)
        results.append(result)
    return {
        "total": len(lead_ids),
        "successful": sum(1 for r in results if r["success"]),
        "failed": sum(1 for r in results if not r["success"]),
        "results": results,
    }
