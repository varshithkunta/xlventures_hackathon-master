"""
SerpAPI tool for news/web search to discover potential companies.
Falls back to mock data when API key is not available.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.config import settings
from app.memory.sqlite_store import cache_get, cache_set, log_activity


async def search_news(keywords: list[str], num_results: int = 10) -> list[dict[str, Any]]:
    """
    Search for recent news about companies matching keywords.
    Uses SerpAPI if key is available, otherwise falls back to mock data.
    """
    cache_key = f"serpapi_{'_'.join(keywords[:3])}"
    cached = cache_get(cache_key)
    if cached:
        log_activity("Discovery Agent", "Cache hit", f"Using cached SerpAPI results for: {keywords}")
        return cached.get("results", [])

    if settings.has_serpapi:
        results = await _live_search(keywords, num_results)
    else:
        results = _mock_search(keywords, num_results)

    cache_set(cache_key, {"results": results})
    return results


async def _live_search(keywords: list[str], num_results: int) -> list[dict[str, Any]]:
    """Search using live SerpAPI."""
    try:
        import httpx

        query = " ".join(keywords) + " company funding startup"
        params = {
            "q": query,
            "api_key": settings.SERPAPI_KEY,
            "engine": "google",
            "num": num_results,
            "tbm": "nws",  # News search
        }

        async with httpx.AsyncClient() as client:
            response = await client.get("https://serpapi.com/search", params=params, timeout=30)
            response.raise_for_status()
            data = response.json()

        results = []
        for item in data.get("news_results", data.get("organic_results", []))[:num_results]:
            results.append({
                "title": item.get("title", ""),
                "snippet": item.get("snippet", ""),
                "link": item.get("link", ""),
                "source": item.get("source", ""),
                "date": item.get("date", ""),
                "is_mock": False,
            })

        log_activity("Discovery Agent", "SerpAPI search",
                     f"Found {len(results)} results for: {keywords}")
        return results

    except Exception as e:
        log_activity("Discovery Agent", "SerpAPI error", f"Falling back to mock: {str(e)}")
        return _mock_search(keywords, num_results)


def _mock_search(keywords: list[str], num_results: int) -> list[dict[str, Any]]:
    """Return mock search results for demo purposes."""
    mock_file = settings.MOCK_DATA_DIR / "mock_companies.json"
    if mock_file.exists():
        with open(mock_file) as f:
            companies = json.load(f)
        results = []
        for company in companies[:num_results]:
            results.append({
                "title": f"{company['name']} raises {company.get('funding_amount', 'Series A')} funding",
                "snippet": company.get("description", f"{company['name']} is an AI SaaS company"),
                "link": f"https://{company.get('domain', 'example.com')}",
                "source": "Mock News",
                "date": "2024-01-15",
                "company_name": company["name"],
                "domain": company.get("domain", ""),
                "is_mock": True,
            })
        log_activity("Discovery Agent", "Mock search",
                     f"Returned {len(results)} mock results [MOCK DATA]")
        return results

    # Fallback if even mock file doesn't exist
    return [
        {
            "title": "AI Startup raises Series A funding",
            "snippet": "A promising AI SaaS company has secured new funding",
            "link": "https://example.com",
            "source": "Mock News",
            "date": "2024-01-15",
            "company_name": "Example AI Corp",
            "domain": "example.com",
            "is_mock": True,
        }
    ]
