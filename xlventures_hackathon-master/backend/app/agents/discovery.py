"""
Discovery Agent — Monitors web sources and discovers potential companies matching ICP.
"""

from __future__ import annotations

import json
from typing import Any

from app.config import settings
from app.memory.sqlite_store import (
    cache_get,
    cache_set,
    create_lead,
    get_campaign,
    log_activity,
)
from app.models.schemas import EnrichedData, ICP, LeadCreate
from app.tools.serpapi_tool import search_news


async def discover_companies(campaign_id: int) -> dict[str, Any]:
    """
    Discover companies matching the campaign's ICP using web search.
    Returns a dict with discovered lead IDs and messages.
    """
    campaign = get_campaign(campaign_id)
    if not campaign:
        return {"lead_ids": [], "messages": ["Campaign not found"], "errors": ["Campaign not found"]}

    icp = campaign.icp
    triggers = campaign.triggers

    log_activity("Discovery Agent", "Starting discovery",
                 f"Searching for companies matching ICP for campaign '{campaign.name}'",
                 campaign_id=campaign_id)

    # Build search keywords from ICP and triggers
    keywords = _build_search_keywords(icp, triggers)

    # Search for news/companies
    search_results = await search_news(keywords)

    # Parse and classify results
    lead_ids = []
    messages = []

    for result in search_results:
        company_name = result.get("company_name") or _extract_company_name(result.get("title", ""))
        domain = result.get("domain") or _extract_domain(result.get("link", ""))

        if not company_name:
            continue

        # Check if already discovered (avoid duplicates)
        dup_key = f"discovered_{campaign_id}_{company_name.lower().replace(' ', '_')}"
        if cache_get(dup_key):
            messages.append(f"Skipped duplicate: {company_name}")
            continue

        # Calculate initial match score
        initial_score = _quick_match_score(company_name, result, icp)

        # Create enriched data from search result
        enriched = EnrichedData(
            description=result.get("snippet", ""),
            industry=", ".join(icp.industries) if icp.industries else "Technology",
            is_mock=result.get("is_mock", False),
        )

        # Create lead
        lead = create_lead(LeadCreate(
            campaign_id=campaign_id,
            company_name=company_name,
            domain=domain,
            match_score=initial_score,
            enriched_data=enriched,
        ))

        lead_ids.append(lead.id)
        cache_set(dup_key, {"lead_id": lead.id})

        log_activity("Discovery Agent", "Company discovered",
                     f"Discovered {company_name} (score: {initial_score})"
                     + (" [MOCK]" if result.get("is_mock") else ""),
                     campaign_id=campaign_id, lead_id=lead.id)

        messages.append(f"✅ Discovered: {company_name} (initial score: {initial_score})")

    log_activity("Discovery Agent", "Discovery complete",
                 f"Found {len(lead_ids)} companies for campaign '{campaign.name}'",
                 campaign_id=campaign_id)

    return {
        "lead_ids": lead_ids,
        "messages": messages,
        "total_found": len(lead_ids),
    }


def _build_search_keywords(icp: ICP, triggers: list) -> list[str]:
    """Build search keywords from ICP and triggers."""
    keywords = []

    if icp.industries:
        keywords.extend(icp.industries[:2])

    if icp.keywords:
        keywords.extend(icp.keywords[:3])

    if icp.funding_stages:
        keywords.extend(icp.funding_stages[:2])

    # Add trigger keywords
    for trigger in triggers:
        if hasattr(trigger, 'keywords'):
            keywords.extend(trigger.keywords[:3])
        elif isinstance(trigger, dict):
            keywords.extend(trigger.get("keywords", [])[:3])

    # Default keywords if none provided
    if not keywords:
        keywords = ["AI", "SaaS", "startup", "funding", "Series A"]

    return keywords[:8]  # Limit to 8 keywords


def _extract_company_name(title: str) -> str:
    """Extract a company name from a news title."""
    # Simple heuristic: first capitalized phrase before common verbs
    stop_words = {"raises", "secures", "announces", "launches", "acquires",
                  "reports", "unveils", "closes", "gets", "lands", "bags"}
    words = title.split()
    name_parts = []
    for word in words:
        if word.lower() in stop_words:
            break
        name_parts.append(word)
    return " ".join(name_parts).strip("- :,")


def _extract_domain(url: str) -> str:
    """Extract domain from a URL."""
    try:
        from urllib.parse import urlparse
        parsed = urlparse(url)
        domain = parsed.netloc or parsed.path
        domain = domain.replace("www.", "")
        return domain
    except Exception:
        return ""


def _quick_match_score(company_name: str, result: dict, icp: ICP) -> float:
    """Calculate a quick initial match score based on available info."""
    score = 50.0  # Base score

    snippet = (result.get("snippet", "") + " " + result.get("title", "")).lower()

    # Check industry match
    for industry in icp.industries:
        if industry.lower() in snippet:
            score += 10
            break

    # Check tech stack mentions
    tech_matches = sum(1 for tech in icp.tech_stack if tech.lower() in snippet)
    score += min(tech_matches * 5, 15)

    # Check funding stage
    for stage in icp.funding_stages:
        if stage.lower() in snippet:
            score += 10
            break

    # Check keywords
    keyword_matches = sum(1 for kw in icp.keywords if kw.lower() in snippet)
    score += min(keyword_matches * 5, 15)

    return min(score, 100.0)
