"""CSV export for questions (filtered)."""
import csv
import io
from typing import Any, Iterator


def questions_to_csv_rows(questions: list[dict[str, Any]]) -> Iterator[list[str]]:
    """Yield header row then data rows for question export."""
    if not questions:
        yield ["id", "question_text", "country", "year", "category", "paper_id", "paper_title"]
        return
    # Build header from first record keys (normalized)
    sample = questions[0]
    headers = list(sample.keys())
    yield headers
    for q in questions:
        yield [str(q.get(h, "")) for h in headers]


def build_csv_string(questions: list[dict[str, Any]]) -> str:
    """Build a CSV file as string (for download)."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    for row in questions_to_csv_rows(questions):
        writer.writerow(row)
    return buf.getvalue()
