"""Shared filter logic for papers and questions (used by routers and export)."""

from __future__ import annotations

from .topic_category_mapping import expand_category_filter


def _split_pipe_list(val: str | None) -> list[str]:
    """Split multi-value filters (joined with | from the portal)."""
    if not val or not str(val).strip():
        return []
    return [p.strip().lower() for p in str(val).split("|") if p.strip()]


def _topic_haystacks(norm: dict) -> list[str]:
    """Lowercased topic strings from category (str/list) and topics[] (Topic 1/2/3)."""
    values: list[str] = []
    topics = norm.get("topics")
    if isinstance(topics, list):
        for t in topics:
            if t is None:
                continue
            s = str(t).strip()
            if s:
                values.append(s)
    cat = norm.get("category")
    if isinstance(cat, str):
        if cat.strip():
            values.append(cat.strip())
    elif isinstance(cat, list):
        for x in cat:
            if x is None:
                continue
            s = str(x).strip()
            if s:
                values.append(s)
    elif cat is not None:
        s = str(cat).strip()
        if s:
            values.append(s)
    # Dedupe while preserving order
    seen: set[str] = set()
    out: list[str] = []
    for v in values:
        key = v.lower()
        if key not in seen:
            seen.add(key)
            out.append(key)
    return out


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
    if country:
        c_raw = (norm.get("country") or "").strip().lower()
        opts = _split_pipe_list(country)
        if opts and not any(c_raw == o or o in c_raw for o in opts):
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
    response_scale: str | None = None,
) -> bool:
    if q:
        text = (norm.get("question_text") or norm.get("question_text_snippet") or "").lower()
        if q.lower() not in text:
            return False
    if country:
        c_raw = (norm.get("country") or "").strip().lower()
        opts = _split_pipe_list(country)
        if opts and not any(c_raw == o or o in c_raw for o in opts):
            return False
    yr = norm.get("year")
    if year_min is not None and (yr is None or yr < year_min):
        return False
    if year_max is not None and (yr is None or yr > year_max):
        return False
    if category:
        needles = expand_category_filter(category)
        haystacks = _topic_haystacks(norm)
        if needles:
            if not haystacks:
                return False
            if not any(n in h for h in haystacks for n in needles):
                return False
    if response_scale:
        scale_raw = (norm.get("response_scale") or "").strip().lower()
        opts = _split_pipe_list(response_scale)
        if opts and not any(opt in scale_raw for opt in opts):
            return False
    if source:
        pid = norm.get("paper_id")
        if isinstance(pid, list):
            pid = pid[0] if pid else None
        paper = papers_by_id.get(pid) if pid else None
        if not paper and pid and papers_by_document_id:
            paper = papers_by_document_id.get(str(pid).strip())
        org = (
            (paper.get("source_organization") or paper.get("source_title") or "").strip().lower()
            if paper
            else ""
        )
        if org != source.strip().lower():
            return False
    return True
