"""
ChromaDB vector store for long-term memory.
Stores user feedback, rejection reasons, and preferred email templates
for improving future recommendations.
"""

from __future__ import annotations

from typing import Any, Optional

from app.memory.sqlite_store import log_activity

# Lazy-loaded ChromaDB client
_collection = None


def _get_collection():
    """Get or create the ChromaDB collection (lazy initialization)."""
    global _collection
    if _collection is None:
        try:
            import chromadb
            client = chromadb.Client()  # In-memory
            _collection = client.get_or_create_collection(
                name="platform_memory",
                metadata={"hnsw:space": "cosine"},
            )
            log_activity("Memory", "ChromaDB initialized", "Vector store ready")
        except ImportError:
            log_activity("Memory", "ChromaDB not available",
                         "Install chromadb for long-term memory features")
            return None
        except Exception as e:
            log_activity("Memory", "ChromaDB error", str(e))
            return None
    return _collection


def store_feedback(feedback_type: str, content: str, metadata: dict[str, Any] = None):
    """
    Store user feedback in the vector store for future learning.
    
    Args:
        feedback_type: Type of feedback (rejection, email_edit, approval_note)
        content: The feedback text content
        metadata: Additional metadata (company, reason, etc.)
    """
    collection = _get_collection()
    if collection is None:
        return

    doc_id = f"{feedback_type}_{hash(content) % 10000}"
    meta = {"type": feedback_type}
    if metadata:
        # ChromaDB metadata must be str, int, float, or bool
        for k, v in metadata.items():
            if isinstance(v, (str, int, float, bool)):
                meta[k] = v
            else:
                meta[k] = str(v)

    try:
        collection.upsert(
            ids=[doc_id],
            documents=[content],
            metadatas=[meta],
        )
        log_activity("Memory", "Feedback stored",
                     f"Stored {feedback_type} feedback: {content[:100]}")
    except Exception as e:
        log_activity("Memory", "Store error", str(e))


def query_similar_feedback(query: str, feedback_type: Optional[str] = None,
                           n_results: int = 5) -> list[dict[str, Any]]:
    """
    Query for similar past feedback to inform future decisions.
    
    Args:
        query: The query text
        feedback_type: Optional filter by feedback type
        n_results: Number of results to return
    """
    collection = _get_collection()
    if collection is None:
        return []

    try:
        where_filter = {"type": feedback_type} if feedback_type else None
        results = collection.query(
            query_texts=[query],
            n_results=n_results,
            where=where_filter,
        )

        feedback_list = []
        if results and results["documents"]:
            for i, doc in enumerate(results["documents"][0]):
                feedback_list.append({
                    "content": doc,
                    "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                    "distance": results["distances"][0][i] if results["distances"] else 0,
                })

        return feedback_list

    except Exception as e:
        log_activity("Memory", "Query error", str(e))
        return []


def store_rejection(company_name: str, reason: str, lead_data: dict[str, Any] = None):
    """Store a lead rejection for learning."""
    content = f"Rejected {company_name}: {reason}"
    metadata = {"company": company_name, "reason": reason}
    if lead_data:
        metadata["industry"] = lead_data.get("industry", "")
        metadata["employees"] = lead_data.get("employees", 0)
    store_feedback("rejection", content, metadata)


def store_email_edit(company_name: str, original: str, edited: str):
    """Store an email edit to learn preferred templates."""
    content = f"Email edit for {company_name}. Edited version: {edited}"
    store_feedback("email_edit", content, {
        "company": company_name,
        "original_length": len(original),
        "edited_length": len(edited),
    })


def get_rejection_patterns(industry: str = "", n_results: int = 5) -> list[dict[str, Any]]:
    """Get past rejection patterns to avoid similar leads."""
    query = f"rejection patterns for {industry}" if industry else "lead rejection reasons"
    return query_similar_feedback(query, feedback_type="rejection", n_results=n_results)


def get_email_preferences(company_type: str = "", n_results: int = 3) -> list[dict[str, Any]]:
    """Get preferred email styles from past edits."""
    query = f"email preferences for {company_type}" if company_type else "preferred email template"
    return query_similar_feedback(query, feedback_type="email_edit", n_results=n_results)
