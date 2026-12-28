<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `cd site && bunx --no-install --package @tanstack/intent intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `cd site && bunx --no-install --package @tanstack/intent intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## Project workflow

- Run Python CLIs from the repository root as `uv run python -m scripts.<module>`; running `scripts/<module>.py` directly breaks the `scripts` imports. Python is pinned to 3.13.
- Cookbook processing flows through `collate_pages`, `run_ocr`, `parse_markdown`, `llm_cleanup`, then `prepare_frontend_data`. OCR and cleanup need `MISTRAL_API_KEY`; frontend artifacts go to `tmp/data/` (git-ignored).
- In `site/`, use `bun run dev`, `bun run build`, `bun run lint`, `bun run format`, or `bun run generate-routes`. Edit file-based routes under `src/routes/`, not generated `src/routeTree.gen.ts`.
- `bun run check` runs Biome, not TypeScript; run `bunx --no-install tsc --noEmit` separately. No test script is configured.
