# Aunt May's Brownies Cookbook Reconstruction

## Scanning

Split into 3 batches, front-sides and back-sides separate, rotated 90 degrees clockwise for feeder guides. Cookbook pages are roughly half a letter page (rotated); scanned full letter size.

To collate and combine: match sections, fan together fronts and backs, rotate 270 degrees, and crop.

## OCR

Mistral OCR, extracting footers to capture original page numbers. Page index and footer text inserted in page-end HTML comment.

## Page processing

1. Identify frontmatter as all pages prior to page with footer text `1`.
2. Separate main text pages.
3. Identify section title pages as `SECTION N`
4. Identify separate recipes with all-caps in first line of page
5. Identify index as page starting with `INDEX`
