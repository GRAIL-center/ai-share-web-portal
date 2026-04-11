"""One-off script to test Airtable connection. Run from backend: python check_airtable.py"""
import asyncio
import sys


async def check():
    from app.config import AIRTABLE_TOKEN, AIRTABLE_BASE_ID
    from app.airtable_client import fetch_records, papers_table, surveys_table, questions_table

    print("Token loaded:", "Yes" if AIRTABLE_TOKEN and AIRTABLE_TOKEN != "pat_xxx" else "No")
    print("Base ID:", AIRTABLE_BASE_ID or "(not set)")
    if not AIRTABLE_TOKEN or not AIRTABLE_BASE_ID:
        print("ERROR: Set AIRTABLE_TOKEN and AIRTABLE_BASE_ID in backend/.env")
        sys.exit(1)

    # Test without view first (in case Portal view doesn't exist yet)
    from app.airtable_client import fetch_records as fr
    for name, table_fn, kind in [
        ("Papers", papers_table, "papers"),
        ("Surveys", surveys_table, "surveys"),
        ("Questions", questions_table, "questions"),
    ]:
        try:
            records, _ = await fr(table_fn(), table_kind=None, page_size=1)  # no view
            cols = list(records[0].get("fields", {}).keys()) if records else []
            col_preview = cols[:8] if len(cols) > 8 else cols
            print(f"{name}: OK — {len(records)} record(s), columns: {col_preview}")
        except Exception as e:
            print(f"{name}: FAIL — {e}")
            sys.exit(1)
    print()
    print("All tables reachable. Connection is working.")


if __name__ == "__main__":
    asyncio.run(check())
