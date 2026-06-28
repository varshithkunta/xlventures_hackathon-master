"""
Email generation and sending tool.
Uses OpenAI for personalized email generation, with mock fallback.
"""

from __future__ import annotations

import json
from typing import Any

from app.config import settings
from app.memory.sqlite_store import cache_get, cache_set, log_activity


async def generate_email(
    contact_name: str,
    contact_title: str,
    company_name: str,
    company_description: str = "",
    trigger: str = "",
    sender_name: str = "Alex Johnson",
    sender_company: str = "TechReach AI",
) -> dict[str, Any]:
    """
    Generate a personalized outreach email using LLM or mock template.
    """
    cache_key = f"email_{company_name}_{contact_name}".replace(" ", "_").lower()
    cached = cache_get(cache_key)
    if cached:
        log_activity("Execution Agent", "Cache hit", f"Using cached email for {contact_name}")
        return cached

    if settings.has_openai:
        result = await _generate_with_llm(
            contact_name, contact_title, company_name,
            company_description, trigger, sender_name, sender_company
        )
    else:
        result = _generate_mock(
            contact_name, contact_title, company_name,
            company_description, trigger, sender_name, sender_company
        )

    cache_set(cache_key, result)
    return result


async def _generate_with_llm(
    contact_name: str, contact_title: str, company_name: str,
    company_description: str, trigger: str, sender_name: str, sender_company: str,
) -> dict[str, Any]:
    """Generate email using Grok (xAI API)."""
    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(
            api_key=settings.GROK_API_KEY,
            base_url=settings.LLM_BASE_URL,
        )

        prompt = f"""Write a personalized B2B outreach email with the following details:

Recipient: {contact_name}, {contact_title} at {company_name}
Company Context: {company_description}
Trigger/Reason for outreach: {trigger or 'Recent company growth and funding'}
Sender: {sender_name} from {sender_company}

Requirements:
- Professional but conversational tone
- Reference the specific trigger/news
- Keep it under 150 words
- Include a clear call-to-action
- Don't be too salesy

Return ONLY a JSON object with "subject" and "body" keys."""

        response = await client.chat.completions.create(
            model=settings.LLM_MODEL,
            messages=[{"role": "user", "content": prompt}],
            temperature=settings.LLM_TEMPERATURE,
            max_tokens=500,
        )

        content = response.choices[0].message.content.strip()
        # Try to parse JSON from response
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        email_data = json.loads(content)
        email_data["is_mock"] = False
        email_data["model_used"] = settings.LLM_MODEL

        log_activity("Execution Agent", "Email generated",
                     f"LLM-generated email for {contact_name} at {company_name}")
        return email_data

    except Exception as e:
        log_activity("Execution Agent", "LLM error",
                     f"Falling back to mock email: {str(e)}")
        return _generate_mock(
            contact_name, contact_title, company_name,
            company_description, trigger, sender_name, sender_company
        )


def _generate_mock(
    contact_name: str, contact_title: str, company_name: str,
    company_description: str, trigger: str, sender_name: str, sender_company: str,
) -> dict[str, Any]:
    """Generate a mock email template."""
    subject = f"Quick question about {company_name}'s growth plans"

    body = f"""Hi {contact_name},

I noticed {company_name}'s recent {trigger or 'funding announcement'} — congratulations! {company_description[:100] + '...' if len(company_description) > 100 else company_description}

As {contact_title}, you're likely thinking about scaling your team and tech infrastructure. At {sender_company}, we help companies like {company_name} accelerate their growth with AI-powered solutions.

I'd love to share how we've helped similar companies reduce their operational costs by 40% while scaling 3x faster.

Would you be open to a 15-minute call this week?

Best regards,
{sender_name}
{sender_company}

P.S. I put together a quick case study that might be relevant — happy to share if you're interested."""

    log_activity("Execution Agent", "Mock email generated",
                 f"Template email for {contact_name} at {company_name} [MOCK]")

    return {
        "subject": subject,
        "body": body,
        "is_mock": True,
        "model_used": "template",
    }


async def send_email(to_email: str, subject: str, body: str) -> dict[str, Any]:
    """
    Send an email (mock implementation for hackathon).
    In production, this would integrate with SendGrid, SES, etc.
    """
    log_activity("Execution Agent", "Email sent (mock)",
                 f"Mock sent to {to_email}: {subject[:50]}...")
    return {
        "status": "sent_mock",
        "to": to_email,
        "subject": subject,
        "message": "Email sending is mocked for demo. In production, integrate with SendGrid/SES.",
    }
