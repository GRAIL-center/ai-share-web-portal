"""Pydantic models for question API responses."""
from pydantic import BaseModel
from typing import Optional


class QuestionSummary(BaseModel):
    id: str
    question_text_snippet: Optional[str] = None
    country: Optional[str] = None
    year: Optional[int] = None
    category: Optional[str] = None
    topics: Optional[list[str]] = None
    paper_id: Optional[str] = None
    paper_title: Optional[str] = None


class QuestionDetail(BaseModel):
    id: str
    question_text: Optional[str] = None
    question_text_snippet: Optional[str] = None
    response_scale: Optional[str] = None
    category: Optional[str] = None
    topics: Optional[list[str]] = None
    country: Optional[str] = None
    year: Optional[int] = None
    fieldwork_date: Optional[str] = None
    sample_size: Optional[int] = None
    paper_id: Optional[str] = None
    paper_title: Optional[str] = None
    paper_doi: Optional[str] = None
    percentages: Optional[dict] = None  # e.g. agreement/neutral/disagreement if available


class QuestionListResponse(BaseModel):
    questions: list[QuestionSummary]
    total: int
    page: int
    page_size: int
