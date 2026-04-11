# Contributing to AI SHARE (Coding & Data)

This guide is for coders and contributors who add or maintain data in the AI SHARE Airtable base. The **web portal is read-only** and does not change how you code; it only exposes the data you enter.

## How coding works

1. **Coders** read papers and survey documents (PDFs, reports).
2. They enter **structured information** into the project’s Airtable base.
3. The **web portal** reads from Airtable and lets researchers search, filter, and export that metadata — no Airtable access required.

## Adding a new study (paper)

1. **Access**: Ensure you have edit access to the AI SHARE Airtable base (contact the project team if not).

2. **Paper record**: In the **Paper-level** table, create a new record with:
   - Document ID / title
   - DOI (if available)
   - Authors, year, source organization
   - Country or region if defined at the document level

3. **Survey records**: In the **Survey-level** table, add one record per survey/wave, linked to the paper:
   - Country, fieldwork date, sample size

4. **Question records**: In the **Question-level** table, add one record per question, linked to the paper (or survey):
   - Question text
   - Response scale / options
   - Category or topic tag
   - Any percentage breakdowns (agreement/neutral/disagreement) if available

5. **Do not** put internal-only information in fields that the portal might expose. Use separate columns for coder name, status, deadlines, and internal notes; the portal is configured to hide these.

## Best practices

- **Consistency**: Use the same category and scale conventions as existing records so filters and exports are useful.
- **Completeness**: Fill DOI, year, and country when possible so users can filter and cite correctly.
- **Linking**: Correctly link questions to the right paper (and survey if applicable) so detail pages and exports are accurate.

## Reporting issues

- For **data or coding** questions: contact the AI SHARE research team.
- For **web portal** bugs or feature requests: open an issue in the `ai-share-web-portal` repo (Grail org).
