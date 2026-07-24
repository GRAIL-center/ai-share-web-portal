"""Pydantic models for question API responses."""
from pydantic import BaseModel
from typing import Optional, Union


class QuestionSummary(BaseModel):
    id: str
    question_text_snippet: Optional[str] = None
    country: Optional[str] = None
    year: Optional[int] = None  # back-compat alias of display_year
    question_year: Optional[int] = None
    survey_year: Optional[int] = None
    paper_year: Optional[int] = None
    display_year: Optional[int] = None
    category: Optional[str] = None
    paper_id: Optional[str] = None
    paper_title: Optional[str] = None
    source_title: Optional[str] = None
    paper_doi: Optional[str] = None
    paper_link: Optional[str] = None


class QuestionDetail(BaseModel):
    id: str
    question_text: Optional[str] = None
    response_scale: Optional[str] = None
    category: Optional[str] = None
    country: Optional[str] = None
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


# ---- Question detail bundle (question + resolved survey/paper + related) ----

class QuestionPublicDetail(BaseModel):
    id: str
    question_id: Optional[Union[str, int]] = None
    question_text: Optional[str] = None
    question_text_snippet: Optional[str] = None
    topics: Optional[list[str]] = None
    category: Optional[str] = None
    technology: Optional[Union[list[str], str]] = None
    themes: Optional[Union[list[str], str]] = None
    concept: Optional[str] = None
    setting_target: Optional[str] = None
    response_type: Optional[str] = None
    response_scale: Optional[str] = None
    response_choices: Optional[Union[str, int]] = None
    dont_know_option: Optional[str] = None
    composite_index: Optional[Union[int, float, str]] = None
    country: Optional[str] = None
    sample_size: Optional[Union[int, str]] = None
    year: Optional[Union[int, str]] = None
    question_year: Optional[int] = None
    survey_year: Optional[int] = None
    paper_year: Optional[int] = None
    display_year: Optional[int] = None
    survey_code: Optional[str] = None
    paper_title: Optional[str] = None
    source_title: Optional[str] = None
    paper_doi: Optional[str] = None
    paper_link: Optional[str] = None


class SurveyPublicDetail(BaseModel):
    id: str
    survey_code: Optional[str] = None
    document_id: Optional[str] = None
    country: Optional[str] = None
    sample_size: Optional[Union[int, str]] = None
    fieldwork_date: Optional[str] = None
    fieldwork_year: Optional[Union[str, int]] = None
    mode_of_interview: Optional[str] = None
    sampling: Optional[str] = None
    research_type: Optional[str] = None
    respondent_group: Optional[str] = None


class PaperPublicDetail(BaseModel):
    id: str
    document_id: Optional[str] = None
    title: Optional[str] = None
    year: Optional[Union[int, str]] = None
    authors: Optional[str] = None
    source_title: Optional[str] = None
    doi: Optional[str] = None
    link: Optional[str] = None
    raw_data_link: Optional[str] = None
    paper_type: Optional[str] = None
    journal_discipline: Optional[str] = None
    keyword: Optional[str] = None


class RelatedQuestion(BaseModel):
    id: str
    question_text_snippet: Optional[str] = None
    year: Optional[Union[int, str]] = None
    concept: Optional[str] = None
    response_type: Optional[str] = None


class QuestionDetailBundle(BaseModel):
    question: QuestionPublicDetail
    survey: Optional[SurveyPublicDetail] = None
    paper: Optional[PaperPublicDetail] = None
    related_questions: list[RelatedQuestion] = []
    link_method: str = "none"
