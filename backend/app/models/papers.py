"""Pydantic models for paper/study API responses."""
from pydantic import BaseModel
from typing import Optional


class PaperSummary(BaseModel):
    id: str  # Airtable record id (recXXX)
    document_id: Optional[str] = None  # AI SHARE Document ID (e.g. D0989)
    title: Optional[str] = None
    year: Optional[int] = None
    doi: Optional[str] = None
    link: Optional[str] = None
    country: Optional[str] = None
    source_organization: Optional[str] = None
    source_title: Optional[str] = None
    authors: Optional[str] = None


class SurveyRef(BaseModel):
    id: str
    country: Optional[str] = None
    fieldwork_date: Optional[str] = None
    sample_size: Optional[int] = None


class QuestionRef(BaseModel):
    id: str
    question_text_snippet: Optional[str] = None
    category: Optional[str] = None
    topics: Optional[list[str]] = None


class PaperDetail(BaseModel):
    id: str
    document_id: Optional[str] = None
    title: Optional[str] = None
    year: Optional[int] = None
    doi: Optional[str] = None
    link: Optional[str] = None
    authors: Optional[str] = None
    source_organization: Optional[str] = None
    source_title: Optional[str] = None
    country: Optional[str] = None
    surveys: list[SurveyRef] = []
    questions: list[QuestionRef] = []


class PaperListResponse(BaseModel):
    papers: list[PaperSummary]
    total: int
    page: int
    page_size: int
