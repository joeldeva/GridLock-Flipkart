"""Shared cloud persistence helpers for deployed AstraFlow services."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Any


FIRESTORE_BACKEND = "firestore"


def uses_firestore() -> bool:
    """Return whether durable Firestore persistence is enabled."""
    return os.getenv("ASTRAFLOW_STORAGE_BACKEND", "local").strip().casefold() == FIRESTORE_BACKEND


@lru_cache(maxsize=1)
def firestore_client() -> Any:
    """Create one Firestore client using Cloud Run application credentials."""
    if not uses_firestore():
        return None

    from google.cloud import firestore

    return firestore.Client()
