"""Pydantic models for survey API responses (used inside paper detail)."""
from pydantic import BaseModel
from typing import Optional


class SurveySummary(BaseModel):
    id: str
    country: Optional[str] = None
    fieldwork_date: Optional[str] = None
    sample_size: Optional[int] = None
    paper_id: Optional[str] = None
