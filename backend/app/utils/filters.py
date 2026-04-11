"""Shared filter logic for papers and questions (used by routers and export)."""


def paper_matches(
    norm: dict,
    q: str | None,
    country: str | None,
    year_min: int | None,
    year_max: int | None,
    source: str | None,
) -> bool:
    if q:
        if q.lower() not in (norm.get("title") or "").lower():
            return False
    if country and (norm.get("country") or "").strip().lower() != country.strip().lower():
        return False
    yr = norm.get("year")
    if year_min is not None and (yr is None or yr < year_min):
        return False
    if year_max is not None and (yr is None or yr > year_max):
        return False
    if source:
        src = (norm.get("source_organization") or norm.get("source_title") or "").strip().lower()
        if src != source.strip().lower():
            return False
    return True


def question_matches(
    norm: dict,
    papers_by_id: dict,
    q: str | None,
    country: str | None,
    year_min: int | None,
    year_max: int | None,
    category: str | None,
    source: str | None,
    papers_by_document_id: dict | None = None,
) -> bool:
    if q:
        text = (norm.get("question_text") or norm.get("question_text_snippet") or "").lower()
        if q.lower() not in text:
            return False
    if country and (norm.get("country") or "").strip().lower() != country.strip().lower():
        return False
    yr = norm.get("year")
    if year_min is not None and (yr is None or yr < year_min):
        return False
    if year_max is not None and (yr is None or yr > year_max):
        return False
    if category and (norm.get("category") or "").strip().lower() != category.strip().lower():
        return False
    if source:
        pid = norm.get("paper_id")
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        paper = papers_by_id.get(pid) if pid else None
        if not paper and pid and papers_by_document_id:
            paper = papers_by_document_id.get(str(pid).strip())
        org = (paper.get("source_organization") or paper.get("source_title") or "").strip().lower() if paper else ""
        if org != source.strip().lower():
            return False
    return True
