"""
Clearbit tool for company enrichment.
Falls back to mock data when API key is not available.
"""

from __future__ import annotations

import json
from typing import Any, Optional

from app.config import settings
from app.memory.sqlite_store import cache_get, cache_set, log_activity
from app.models.schemas import EnrichedData


async def enrich_company(domain: str) -> EnrichedData:
    """
    Enrich company data using Clearbit API or mock data.
    Results are cached to prevent duplicate API calls.
    """
    cache_key = f"clearbit_{domain}"
    cached = cache_get(cache_key)
    if cached:
        log_activity("Enrichment Agent", "Cache hit", f"Using cached Clearbit data for: {domain}")
        return EnrichedData(**cached)

    if settings.has_clearbit:
        data = await _live_enrich(domain)
    else:
        data = _mock_enrich(domain)

    cache_set(cache_key, data.model_dump())
    return data


async def _live_enrich(domain: str) -> EnrichedData:
    """Enrich using live Clearbit API."""
    try:
        import httpx

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"https://company.clearbit.com/v2/companies/find",
                params={"domain": domain},
                headers={"Authorization": f"Bearer {settings.CLEARBIT_KEY}"},
                timeout=30,
            )
            response.raise_for_status()
            data = response.json()

        enriched = EnrichedData(
            description=data.get("description", ""),
            industry=data.get("category", {}).get("industry", ""),
            revenue=_parse_revenue(data.get("metrics", {}).get("annualRevenue")),
            employees=data.get("metrics", {}).get("employees"),
            tech_stack=data.get("tech", [])[:10],
            funding_stage=data.get("crunchbase", {}).get("fundingLastRound", {}).get("fundingType", ""),
            funding_amount=data.get("metrics", {}).get("raised"),
            founded_year=data.get("foundedYear"),
            location=f"{data.get('geo', {}).get('city', '')}, {data.get('geo', {}).get('country', '')}",
            website=f"https://{domain}",
            linkedin_url=data.get("linkedin", {}).get("handle", ""),
            is_mock=False,
        )

        log_activity("Enrichment Agent", "Clearbit enrichment",
                     f"Enriched {domain}: {enriched.employees} employees, {enriched.industry}")
        return enriched

    except Exception as e:
        log_activity("Enrichment Agent", "Clearbit error", f"Falling back to mock for {domain}: {str(e)}")
        return _mock_enrich(domain)


def _mock_enrich(domain: str) -> EnrichedData:
    """Return mock enrichment data."""
    mock_file = settings.MOCK_DATA_DIR / "mock_companies.json"
    if mock_file.exists():
        with open(mock_file) as f:
            companies = json.load(f)
        for company in companies:
            if company.get("domain", "").lower() == domain.lower():
                enriched = EnrichedData(
                    description=company.get("description", ""),
                    industry=company.get("industry", "AI / SaaS"),
                    revenue=company.get("revenue"),
                    employees=company.get("employees"),
                    tech_stack=company.get("tech_stack", []),
                    funding_stage=company.get("funding_stage", "Series A"),
                    funding_amount=company.get("funding_amount"),
                    founded_year=company.get("founded_year"),
                    location=company.get("location", "San Francisco, US"),
                    website=f"https://{domain}",
                    linkedin_url=company.get("linkedin_url", ""),
                    is_mock=True,
                )
                log_activity("Enrichment Agent", "Mock enrichment",
                             f"Mock enriched {domain} [MOCK DATA]")
                return enriched

    # Generic mock fallback
    log_activity("Enrichment Agent", "Mock enrichment", f"Generic mock for {domain} [MOCK DATA]")
    return EnrichedData(
        description=f"Technology company at {domain}",
        industry="Technology / SaaS",
        revenue=5_000_000,
        employees=150,
        tech_stack=["Python", "React", "AWS", "PostgreSQL"],
        funding_stage="Series A",
        funding_amount=10_000_000,
        founded_year=2020,
        location="San Francisco, US",
        website=f"https://{domain}",
        is_mock=True,
    )


def _parse_revenue(value: Any) -> Optional[float]:
    """Parse revenue from various formats."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(str(value).replace(",", "").replace("$", ""))
    except (ValueError, TypeError):
        return None
