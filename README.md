# Aunt May's Brownies New Site

## Quickstart

### Set up the environment

From the repository root, install the Python dependencies, frontend dependencies, and Git pre-commit hook:

```bash
uv sync
cd site
bun install
cd ..
uv run prek install
```

### Generate frontend data

Run this from the repository root to generate the files the frontend reads:

```bash
uv run python -m scripts.prepare_frontend_data data/full_cookbook_data.yaml site/public/data
```

The pre-commit hook also regenerates this data when `data/full_cookbook_data.yaml` changes.

### View the site locally

```bash
cd site
bun run dev
```

Open http://localhost:3000.

### Deploy

See [`deployment/README.md`](deployment/README.md) for deployment instructions.

### Optional: cookbook OCR and cleanup

OCR and LLM cleanup require a Mistral API key. Create a `.env` file in the repository root with:

```dotenv
MISTRAL_API_KEY=your_mistral_api_key
```

`.env` is git-ignored; keep your key private. Pass it to `uv` when running an OCR or cleanup script, for example: `uv run --env-file .env python -m scripts.run_ocr --help`.

See the cookbook data extraction section below for an overview of the processing stages.

## Manually editing the cookbook data

`data/full_cookbook_data.yaml` is the source of truth for the cookbook data. The pre-commit hook processes that file into the data read by the frontend.

## Cookbook data extraction process

### Scanning

Split into 3 batches, front-sides and back-sides separate, rotated 90 degrees clockwise for feeder guides. Cookbook pages are roughly half a letter page (rotated); scanned full letter size.

To collate and combine: match sections, fan together fronts and backs, rotate 270 degrees, and crop.

### OCR

Mistral OCR, extracting footers to capture original page numbers. Page index and footer text inserted in page-end HTML comment.

### Page processing

1. Identify frontmatter as all pages prior to page with footer text `1`.
2. Separate main text pages.
3. Identify section title pages as `SECTION N`
4. Identify separate recipes with all-caps in first line of page
5. Identify index as page starting with `INDEX`

### Recipe processing

The parsed YAML is passed to `scripts.llm_cleanup`, which uses Mistral (`mistral-5-flash`) to clean and structure the cookbook:

1. Process the frontmatter to extract the introduction, acknowledgements, and page-referenced corrections.
2. Process each parsed recipe with its section and the correction notes as context. Applicable corrections are incorporated into the recipe. Up to 15 recipes are processed concurrently.
3. For each recipe, produce a title, URL slug, optional subtitle or note, cleaned Markdown text, structured ingredients (item, quantity, unit, and notes), and 1–5 search keywords.
4. Combine the cleaned frontmatter and recipes with the section metadata, then write the full cookbook as YAML.

The raw parsed index is not carried into this output; frontend recipe indexes are generated from the cleaned recipe metadata in the next step.

### Frontend data

`scripts.prepare_frontend_data` converts the full cookbook YAML into static files under `site/public/data/`. The frontend fetches these files from `/data/`:

- `recipe_slug_index.json` maps each recipe slug to its metadata: title, slug, section slug, keywords, and optional subtitle or note. The table of contents and recipe pages use it to list recipes and look up a recipe by URL.
- `recipe_search_index.json` maps each recipe title (lowercased) and keyword to the matching recipe slugs. The search UI uses it to find candidate recipes.
- `section_index.json` maps each section slug to its title and original section number. It is used to group recipes in the table of contents and label recipe pages.
- `introduction.md` and `acknowledgements.md` contain the corresponding frontmatter text, rendered on the home page.
- `recipes/<slug>.md` contains the Markdown body for that recipe. Recipe pages load this separately from the metadata in `recipe_slug_index.json`.

These are generated frontend assets, not separate sources of truth. Re-run the preparation script after changing the full cookbook YAML.
