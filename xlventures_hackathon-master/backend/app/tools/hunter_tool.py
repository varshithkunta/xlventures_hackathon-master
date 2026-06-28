"""
Hunter.io tool for finding contacts and email addresses.
Falls back to mock data when API key is not available.
"""

from __future__ import annotations

import json
from typing import Any

from app.config import settings
from app.memory.sqlite_store import cache_get, cache_set, log_activity
from app.models.schemas import ContactCreate


async def find_contacts(domain: str, lead_id: int, personas: list[dict] = None) -> list[ContactCreate]:
    """
    Find contacts at a company using Hunter.io or mock data.
    Results are cached to prevent duplicate API calls.
    """
    cache_key = f"hunter_{domain}"
    cached = cache_get(cache_key)
    if cached:
        log_activity("Enrichment Agent", "Cache hit", f"Using cached Hunter data for: {domain}")
        return [ContactCreate(lead_id=lead_id, **c) for c in cached.get("contacts", [])]

    if settings.has_hunter:
        contacts = await _live_find(domain, lead_id, personas)
    else:
        contacts = _mock_find(domain, lead_id, personas)

    # Cache the results (without lead_id since that's instance-specific)
    cache_data = [{"name": c.name, "title": c.title, "email": c.email,
                   "phone": c.phone, "linkedin_url": c.linkedin_url,
                   "verified": c.verified, "is_mock": c.is_mock} for c in contacts]
    cache_set(cache_key, {"contacts": cache_data})
    return contacts


async def _live_find(domain: str, lead_id: int, personas: list[dict] = None) -> list[ContactCreate]:
    """Find contacts using live Hunter.io API."""
    try:
        import httpx

        async with httpx.AsyncClient() as client:
            response = await client.get(
                "https://api.hunter.io/v2/domain-search",
                params={"domain": domain, "api_key": settings.HUNTER_KEY, "limit": 5},
                timeout=30,
            )
            response.raise_for_status()
            data = response.json()

        contacts = []
        for email_data in data.get("data", {}).get("emails", []):
            first = email_data.get("first_name", "")
            last = email_data.get("last_name", "")
            contacts.append(ContactCreate(
                lead_id=lead_id,
                name=f"{first} {last}".strip() or "Unknown",
                title=email_data.get("position", ""),
                email=email_data.get("value", ""),
                phone=email_data.get("phone_number", "") or "",
                linkedin_url=email_data.get("linkedin", "") or "",
                verified=email_data.get("confidence", 0) > 80,
                is_mock=False,
            ))

        log_activity("Enrichment Agent", "Hunter.io search",
                     f"Found {len(contacts)} contacts at {domain}")
        return contacts

    except Exception as e:
        log_activity("Enrichment Agent", "Hunter.io error",
                     f"Falling back to mock for {domain}: {str(e)}")
        return _mock_find(domain, lead_id, personas)


def _mock_find(domain: str, lead_id: int, personas: list[dict] = None) -> list[ContactCreate]:
    """Return mock contacts for demo purposes."""
    mock_file = settings.MOCK_DATA_DIR / "mock_contacts.json"
    if mock_file.exists():
        with open(mock_file) as f:
            all_contacts = json.load(f)

        contacts = []
        for c in all_contacts:
            if c.get("domain", "").lower() == domain.lower():
                contacts.append(ContactCreate(
                    lead_id=lead_id,
                    name=c.get("name", ""),
                    title=c.get("title", ""),
                    email=c.get("email", ""),
                    phone=c.get("phone", ""),
                    linkedin_url=c.get("linkedin_url", ""),
                    verified=c.get("verified", False),
                    is_mock=True,
                ))

        if contacts:
            log_activity("Enrichment Agent", "Mock contacts",
                         f"Found {len(contacts)} mock contacts for {domain} [MOCK DATA]")
            return contacts

    # Generic fallback
    target_titles = ["CTO", "VP of Engineering", "Head of Product"]
    if personas:
        target_titles = [p.get("title", "CTO") for p in personas[:3]]

    log_activity("Enrichment Agent", "Mock contacts",
                 f"Generated generic mock contacts for {domain} [MOCK DATA]")

    return [
        ContactCreate(
            lead_id=lead_id,
            name=f"Contact {i + 1}",
            title=title,
            email=f"{title.lower().replace(' ', '.')}@{domain}",
            phone=f"+1-555-{100 + i:03d}-{1000 + i:04d}",
            linkedin_url=f"https://linkedin.com/in/{title.lower().replace(' ', '-')}-{domain.split('.')[0]}",
            verified=False,
            is_mock=True,
        )
        for i, title in enumerate(target_titles)
    ]
