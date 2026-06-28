"""
SQLite storage layer for the Agentic AI Platform.
Handles all CRUD operations, schema creation, and short-term memory caching.
"""

from __future__ import annotations

import json
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional

from app.models.schemas import (
    ActionResponse,
    ActionStatus,
    ActionType,
    CampaignResponse,
    CampaignStatus,
    ContactCreate,
    ContactResponse,
    DashboardStats,
    EnrichedData,
    ICP,
    LeadCreate,
    LeadResponse,
    LeadStatus,
    MemoryEntry,
    Persona,
    Trigger,
)

# Default database path (will be overridden by config if available)
_db_path = None

# Memory cache TTL (24 hours)
CACHE_TTL_SECONDS = 24 * 60 * 60


def get_db_path() -> Path:
    """Get the database path, creating parent directories if needed."""
    global _db_path
    if _db_path is None:
        try:
            from app.config import settings
            _db_path = settings.DB_PATH
        except Exception:
            _db_path = Path(__file__).parent.parent.parent.parent / "data" / "platform.db"
    _db_path.parent.mkdir(parents=True, exist_ok=True)
    return _db_path


@contextmanager
def get_connection(db_path: Optional[Path] = None):
    """Context manager for SQLite connections."""
    path = db_path or get_db_path()
    conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


# ── Schema Creation ────────────────────────────────────────────────────────────

def init_database(db_path: Optional[Path] = None):
    """Create all tables if they don't exist."""
    with get_connection(db_path) as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS campaigns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                icp_json TEXT NOT NULL DEFAULT '{}',
                personas_json TEXT NOT NULL DEFAULT '[]',
                triggers_json TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'active',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER NOT NULL,
                company_name TEXT NOT NULL,
                domain TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'discovered',
                match_score REAL NOT NULL DEFAULT 0.0,
                enriched_data_json TEXT DEFAULT NULL,
                rejection_reason TEXT DEFAULT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
            );

            CREATE TABLE IF NOT EXISTS contacts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lead_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                linkedin_url TEXT NOT NULL DEFAULT '',
                verified INTEGER NOT NULL DEFAULT 0,
                is_mock INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (lead_id) REFERENCES leads(id)
            );

            CREATE TABLE IF NOT EXISTS memory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT NOT NULL UNIQUE,
                value_json TEXT NOT NULL,
                timestamp TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lead_id INTEGER NOT NULL,
                action_type TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                result_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (lead_id) REFERENCES leads(id)
            );

            CREATE TABLE IF NOT EXISTS activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                campaign_id INTEGER,
                lead_id INTEGER,
                agent_name TEXT NOT NULL,
                action TEXT NOT NULL,
                details TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_leads_campaign ON leads(campaign_id);
            CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
            CREATE INDEX IF NOT EXISTS idx_contacts_lead ON contacts(lead_id);
            CREATE INDEX IF NOT EXISTS idx_actions_lead ON actions(lead_id);
            CREATE INDEX IF NOT EXISTS idx_memory_key ON memory(key);
            CREATE INDEX IF NOT EXISTS idx_activity_campaign ON activity_log(campaign_id);
        """)


# ── Campaign CRUD ──────────────────────────────────────────────────────────────

def create_campaign(name: str, icp: ICP, personas: list[Persona], triggers: list[Trigger]) -> CampaignResponse:
    """Create a new campaign."""
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO campaigns (name, icp_json, personas_json, triggers_json) VALUES (?, ?, ?, ?)",
            (name, icp.model_dump_json(), json.dumps([p.model_dump() for p in personas]),
             json.dumps([t.model_dump() for t in triggers]))
        )
        campaign_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
        return _row_to_campaign(row)


def get_campaigns() -> list[CampaignResponse]:
    """Get all campaigns with lead counts."""
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM campaigns ORDER BY created_at DESC").fetchall()
        campaigns = []
        for row in rows:
            campaign = _row_to_campaign(row)
            # Get lead counts
            lead_count = conn.execute(
                "SELECT COUNT(*) FROM leads WHERE campaign_id = ?", (row["id"],)
            ).fetchone()[0]
            pending = conn.execute(
                "SELECT COUNT(*) FROM leads WHERE campaign_id = ? AND status = 'validated'",
                (row["id"],)
            ).fetchone()[0]
            campaign.lead_count = lead_count
            campaign.pending_approval = pending
            campaigns.append(campaign)
        return campaigns


def get_campaign(campaign_id: int) -> Optional[CampaignResponse]:
    """Get a single campaign by ID."""
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM campaigns WHERE id = ?", (campaign_id,)).fetchone()
        if not row:
            return None
        campaign = _row_to_campaign(row)
        campaign.lead_count = conn.execute(
            "SELECT COUNT(*) FROM leads WHERE campaign_id = ?", (campaign_id,)
        ).fetchone()[0]
        campaign.pending_approval = conn.execute(
            "SELECT COUNT(*) FROM leads WHERE campaign_id = ? AND status = 'validated'",
            (campaign_id,)
        ).fetchone()[0]
        return campaign


def _row_to_campaign(row: sqlite3.Row) -> CampaignResponse:
    """Convert a database row to a CampaignResponse."""
    return CampaignResponse(
        id=row["id"],
        name=row["name"],
        icp=ICP.model_validate_json(row["icp_json"]),
        personas=[Persona(**p) for p in json.loads(row["personas_json"])],
        triggers=[Trigger(**t) for t in json.loads(row["triggers_json"])],
        status=CampaignStatus(row["status"]),
        created_at=row["created_at"],
    )


# ── Lead CRUD ──────────────────────────────────────────────────────────────────

def create_lead(lead: LeadCreate) -> LeadResponse:
    """Create a new lead."""
    enriched_json = lead.enriched_data.model_dump_json() if lead.enriched_data else None
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO leads (campaign_id, company_name, domain, match_score, enriched_data_json) "
            "VALUES (?, ?, ?, ?, ?)",
            (lead.campaign_id, lead.company_name, lead.domain, lead.match_score, enriched_json)
        )
        lead_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM leads WHERE id = ?", (lead_id,)).fetchone()
        return _row_to_lead(row, conn)


def get_leads(campaign_id: int, status: Optional[str] = None) -> list[LeadResponse]:
    """Get leads for a campaign, optionally filtered by status."""
    with get_connection() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM leads WHERE campaign_id = ? AND status = ? ORDER BY match_score DESC",
                (campaign_id, status)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM leads WHERE campaign_id = ? ORDER BY match_score DESC",
                (campaign_id,)
            ).fetchall()
        return [_row_to_lead(row, conn) for row in rows]


def get_lead(lead_id: int) -> Optional[LeadResponse]:
    """Get a single lead by ID."""
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM leads WHERE id = ?", (lead_id,)).fetchone()
        if not row:
            return None
        return _row_to_lead(row, conn)


def update_lead_status(lead_id: int, status: LeadStatus, rejection_reason: Optional[str] = None):
    """Update a lead's status."""
    with get_connection() as conn:
        if rejection_reason:
            conn.execute(
                "UPDATE leads SET status = ?, rejection_reason = ? WHERE id = ?",
                (status.value, rejection_reason, lead_id)
            )
        else:
            conn.execute("UPDATE leads SET status = ? WHERE id = ?", (status.value, lead_id))


def update_lead_enriched_data(lead_id: int, enriched_data: EnrichedData, match_score: Optional[float] = None):
    """Update a lead's enriched data and optionally its match score."""
    with get_connection() as conn:
        if match_score is not None:
            conn.execute(
                "UPDATE leads SET enriched_data_json = ?, match_score = ?, status = 'enriched' WHERE id = ?",
                (enriched_data.model_dump_json(), match_score, lead_id)
            )
        else:
            conn.execute(
                "UPDATE leads SET enriched_data_json = ?, status = 'enriched' WHERE id = ?",
                (enriched_data.model_dump_json(), lead_id)
            )


def _row_to_lead(row: sqlite3.Row, conn: sqlite3.Connection) -> LeadResponse:
    """Convert a database row to a LeadResponse."""
    # Get contacts for this lead
    contact_rows = conn.execute(
        "SELECT * FROM contacts WHERE lead_id = ?", (row["id"],)
    ).fetchall()
    contacts = [_row_to_contact(cr) for cr in contact_rows]

    enriched = None
    if row["enriched_data_json"]:
        enriched = EnrichedData.model_validate_json(row["enriched_data_json"])

    return LeadResponse(
        id=row["id"],
        campaign_id=row["campaign_id"],
        company_name=row["company_name"],
        domain=row["domain"],
        status=LeadStatus(row["status"]),
        match_score=row["match_score"],
        enriched_data=enriched,
        contacts=contacts,
        created_at=row["created_at"],
        rejection_reason=row["rejection_reason"],
    )


# ── Contact CRUD ───────────────────────────────────────────────────────────────

def create_contact(contact: ContactCreate) -> ContactResponse:
    """Create a new contact."""
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO contacts (lead_id, name, title, email, phone, linkedin_url, verified, is_mock) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (contact.lead_id, contact.name, contact.title, contact.email,
             contact.phone, contact.linkedin_url, int(contact.verified), int(contact.is_mock))
        )
        contact_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,)).fetchone()
        return _row_to_contact(row)


def get_contacts(lead_id: int) -> list[ContactResponse]:
    """Get contacts for a lead."""
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM contacts WHERE lead_id = ?", (lead_id,)).fetchall()
        return [_row_to_contact(row) for row in rows]


def _row_to_contact(row: sqlite3.Row) -> ContactResponse:
    """Convert a database row to a ContactResponse."""
    return ContactResponse(
        id=row["id"],
        lead_id=row["lead_id"],
        name=row["name"],
        title=row["title"],
        email=row["email"],
        phone=row["phone"],
        linkedin_url=row["linkedin_url"],
        verified=bool(row["verified"]),
        is_mock=bool(row["is_mock"]),
    )


# ── Action CRUD ────────────────────────────────────────────────────────────────

def create_action(lead_id: int, action_type: ActionType, result: dict[str, Any] = None,
                  status: ActionStatus = ActionStatus.PENDING) -> ActionResponse:
    """Create an action record."""
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO actions (lead_id, action_type, status, result_json) VALUES (?, ?, ?, ?)",
            (lead_id, action_type.value, status.value, json.dumps(result or {}))
        )
        action_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM actions WHERE id = ?", (action_id,)).fetchone()
        return _row_to_action(row)


def update_action(action_id: int, status: ActionStatus, result: dict[str, Any]):
    """Update an action's status and result."""
    with get_connection() as conn:
        conn.execute(
            "UPDATE actions SET status = ?, result_json = ? WHERE id = ?",
            (status.value, json.dumps(result), action_id)
        )


def get_actions(lead_id: int) -> list[ActionResponse]:
    """Get actions for a lead."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM actions WHERE lead_id = ? ORDER BY created_at DESC", (lead_id,)
        ).fetchall()
        return [_row_to_action(row) for row in rows]


def _row_to_action(row: sqlite3.Row) -> ActionResponse:
    """Convert a database row to an ActionResponse."""
    return ActionResponse(
        id=row["id"],
        lead_id=row["lead_id"],
        action_type=ActionType(row["action_type"]),
        status=ActionStatus(row["status"]),
        result=json.loads(row["result_json"]),
        created_at=row["created_at"],
    )


# ── Memory / Cache ─────────────────────────────────────────────────────────────

def cache_get(key: str) -> Optional[dict[str, Any]]:
    """Get a cached value if it exists and hasn't expired (24h TTL)."""
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM memory WHERE key = ?", (key,)).fetchone()
        if not row:
            return None
        # Check TTL
        cached_time = datetime.fromisoformat(row["timestamp"])
        if datetime.utcnow() - cached_time > timedelta(seconds=CACHE_TTL_SECONDS):
            conn.execute("DELETE FROM memory WHERE key = ?", (key,))
            return None
        return json.loads(row["value_json"])


def cache_set(key: str, value: dict[str, Any]):
    """Store a value in the cache."""
    with get_connection() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO memory (key, value_json, timestamp) VALUES (?, ?, ?)",
            (key, json.dumps(value), datetime.utcnow().isoformat())
        )


def cache_clear():
    """Clear all cached entries."""
    with get_connection() as conn:
        conn.execute("DELETE FROM memory")


# ── Activity Log ───────────────────────────────────────────────────────────────

def log_activity(agent_name: str, action: str, details: str = "",
                 campaign_id: Optional[int] = None, lead_id: Optional[int] = None):
    """Log an agent activity for the activity feed."""
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO activity_log (campaign_id, lead_id, agent_name, action, details) "
            "VALUES (?, ?, ?, ?, ?)",
            (campaign_id, lead_id, agent_name, action, details)
        )


def get_activity_log(campaign_id: Optional[int] = None, limit: int = 50) -> list[dict[str, Any]]:
    """Get recent activity log entries."""
    with get_connection() as conn:
        if campaign_id:
            rows = conn.execute(
                "SELECT * FROM activity_log WHERE campaign_id = ? ORDER BY created_at DESC LIMIT ?",
                (campaign_id, limit)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]


# ── Dashboard Stats ────────────────────────────────────────────────────────────

def get_dashboard_stats(campaign_id: Optional[int] = None) -> DashboardStats:
    """Get aggregate dashboard statistics."""
    with get_connection() as conn:
        where = "WHERE campaign_id = ?" if campaign_id else ""
        params = (campaign_id,) if campaign_id else ()

        total = conn.execute(f"SELECT COUNT(*) FROM leads {where}", params).fetchone()[0]

        status_counts = {}
        for status in LeadStatus:
            status_where = f"WHERE status = ?" if not campaign_id else f"WHERE campaign_id = ? AND status = ?"
            status_params = (status.value,) if not campaign_id else (campaign_id, status.value)
            status_counts[status.value] = conn.execute(
                f"SELECT COUNT(*) FROM leads {status_where}", status_params
            ).fetchone()[0]

        avg_score = conn.execute(
            f"SELECT COALESCE(AVG(match_score), 0) FROM leads {where}", params
        ).fetchone()[0]

        total_campaigns = conn.execute("SELECT COUNT(*) FROM campaigns").fetchone()[0]
        total_actions = conn.execute(f"SELECT COUNT(*) FROM actions").fetchone()[0]

        return DashboardStats(
            total_leads=total,
            discovered=status_counts.get("discovered", 0),
            enriched=status_counts.get("enriched", 0),
            validated=status_counts.get("validated", 0),
            approved=status_counts.get("approved", 0),
            rejected=status_counts.get("rejected", 0),
            actioned=status_counts.get("actioned", 0),
            pending_approval=status_counts.get("validated", 0),
            total_campaigns=total_campaigns,
            total_actions=total_actions,
            avg_match_score=round(avg_score, 1),
        )
