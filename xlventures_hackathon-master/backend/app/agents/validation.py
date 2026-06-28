"""
Validation Agent — Validates leads against ICP criteria and calculates match scores.
"""

from __future__ import annotations

from typing import Any

from app.memory.sqlite_store import (
    get_campaign,
    get_lead,
    log_activity,
    update_lead_status,
)
from app.models.schemas import EnrichedData, ICP, LeadStatus


# Minimum score to pass validation
VALIDATION_THRESHOLD = 60.0


async def validate_lead(lead_id: int) -> dict[str, Any]:
    """
    Validate a lead against ICP criteria and calculate a detailed match score.
    Leads scoring >= 60 become 'validated' (pending approval).
    Leads scoring < 60 are auto-rejected.
    """
    lead = get_lead(lead_id)
    if not lead:
        return {"success": False, "message": "Lead not found"}

    campaign = get_campaign(lead.campaign_id)
    if not campaign:
        return {"success": False, "message": "Campaign not found"}

    log_activity("Validation Agent", "Starting validation",
                 f"Validating {lead.company_name} against ICP",
                 campaign_id=lead.campaign_id, lead_id=lead_id)

    enriched = lead.enriched_data
    icp = campaign.icp

    # Calculate detailed match score
    score_breakdown = _calculate_match_score(enriched, icp)
    total_score = score_breakdown["total_score"]

    # Update lead status
    if total_score >= VALIDATION_THRESHOLD:
        update_lead_status(lead_id, LeadStatus.VALIDATED)
        status = "validated"
        log_activity("Validation Agent", "Lead validated",
                     f"{lead.company_name} scored {total_score}/100 — pending approval",
                     campaign_id=lead.campaign_id, lead_id=lead_id)
    else:
        reason = f"Match score {total_score}/100 below threshold ({VALIDATION_THRESHOLD})"
        update_lead_status(lead_id, LeadStatus.REJECTED, rejection_reason=reason)
        status = "rejected"
        log_activity("Validation Agent", "Lead auto-rejected",
                     f"{lead.company_name} scored {total_score}/100 — below threshold",
                     campaign_id=lead.campaign_id, lead_id=lead_id)

    return {
        "success": True,
        "lead_id": lead_id,
        "company_name": lead.company_name,
        "total_score": total_score,
        "status": status,
        "breakdown": score_breakdown,
    }


def _calculate_match_score(enriched: EnrichedData | None, icp: ICP) -> dict[str, Any]:
    """
    Calculate a detailed match score with breakdown.
    Categories: Industry (25), Size (25), Tech Stack (20), Funding (20), Bonus (10)
    """
    if not enriched:
        return {
            "total_score": 50.0,
            "industry_score": 0,
            "size_score": 0,
            "tech_score": 0,
            "funding_score": 0,
            "bonus_score": 0,
            "details": ["No enriched data available — using base score"],
        }

    details = []

    # ── Industry Match (0-25 points) ──────────────────────────────────────
    industry_score = 0
    if enriched.industry and icp.industries:
        enriched_industry = enriched.industry.lower()
        for target in icp.industries:
            if target.lower() in enriched_industry or enriched_industry in target.lower():
                industry_score = 25
                details.append(f"✅ Industry match: {enriched.industry}")
                break
        if industry_score == 0:
            # Partial match for related industries
            industry_score = 10
            details.append(f"⚠️ Partial industry match: {enriched.industry}")
    elif not icp.industries:
        industry_score = 20  # No industry filter = generous score
        details.append("ℹ️ No industry filter set")
    else:
        details.append(f"❌ No industry data available")

    # ── Company Size Match (0-25 points) ──────────────────────────────────
    size_score = 0
    if enriched.employees is not None:
        if icp.min_employees <= enriched.employees <= icp.max_employees:
            size_score = 25
            details.append(f"✅ Employee count in range: {enriched.employees}")
        elif enriched.employees < icp.min_employees:
            ratio = enriched.employees / max(icp.min_employees, 1)
            size_score = max(0, int(25 * ratio))
            details.append(f"⚠️ Below min employees: {enriched.employees} < {icp.min_employees}")
        else:
            ratio = icp.max_employees / max(enriched.employees, 1)
            size_score = max(0, int(25 * ratio))
            details.append(f"⚠️ Above max employees: {enriched.employees} > {icp.max_employees}")

        # Revenue check (bonus within size category)
        if enriched.revenue is not None:
            if icp.min_revenue <= enriched.revenue <= icp.max_revenue:
                details.append(f"✅ Revenue in range: ${enriched.revenue:,.0f}")
            else:
                size_score = max(size_score - 5, 0)
                details.append(f"⚠️ Revenue out of range: ${enriched.revenue:,.0f}")
    else:
        size_score = 12  # Unknown = mid score
        details.append("ℹ️ No employee data available")

    # ── Tech Stack Match (0-20 points) ────────────────────────────────────
    tech_score = 0
    if enriched.tech_stack and icp.tech_stack:
        enriched_tech_lower = [t.lower() for t in enriched.tech_stack]
        icp_tech_lower = [t.lower() for t in icp.tech_stack]
        matches = sum(1 for t in icp_tech_lower if t in enriched_tech_lower)
        total = len(icp_tech_lower)
        if total > 0:
            tech_score = int(20 * (matches / total))
            details.append(f"{'✅' if matches > 0 else '❌'} Tech stack: {matches}/{total} match")
    elif not icp.tech_stack:
        tech_score = 15  # No filter = generous
        details.append("ℹ️ No tech stack filter set")
    else:
        tech_score = 5
        details.append("ℹ️ No tech stack data available")

    # ── Funding Stage Match (0-20 points) ─────────────────────────────────
    funding_score = 0
    if enriched.funding_stage and icp.funding_stages:
        if enriched.funding_stage.lower() in [f.lower() for f in icp.funding_stages]:
            funding_score = 20
            details.append(f"✅ Funding stage match: {enriched.funding_stage}")
        else:
            funding_score = 8
            details.append(f"⚠️ Funding stage mismatch: {enriched.funding_stage}")
    elif not icp.funding_stages:
        funding_score = 15
        details.append("ℹ️ No funding stage filter set")
    else:
        funding_score = 5
        details.append("ℹ️ No funding data available")

    # ── Bonus Points (0-10) ───────────────────────────────────────────────
    bonus_score = 0
    if enriched.linkedin_url:
        bonus_score += 3
    if enriched.founded_year and enriched.founded_year >= 2018:
        bonus_score += 4
        details.append(f"✅ Recently founded: {enriched.founded_year}")
    if enriched.location:
        bonus_score += 3

    total = min(industry_score + size_score + tech_score + funding_score + bonus_score, 100)

    return {
        "total_score": float(total),
        "industry_score": industry_score,
        "size_score": size_score,
        "tech_score": tech_score,
        "funding_score": funding_score,
        "bonus_score": bonus_score,
        "max_possible": 100,
        "details": details,
    }


async def batch_validate(lead_ids: list[int]) -> dict[str, Any]:
    """Validate multiple leads."""
    results = []
    validated = 0
    rejected = 0
    for lead_id in lead_ids:
        result = await validate_lead(lead_id)
        results.append(result)
        if result.get("status") == "validated":
            validated += 1
        elif result.get("status") == "rejected":
            rejected += 1
    return {
        "total": len(lead_ids),
        "validated": validated,
        "rejected": rejected,
        "results": results,
    }
