import json
from pathlib import Path
from typing import Annotated

import typer
import yaml
from pydantic import TypeAdapter

from scripts.lib.models import FullCookbookData, Recipe, RecipeIndexEntry, SectionTitle

RecipeSlugIndex = dict[str, RecipeIndexEntry]
RecipeSlugIndexAdapter = TypeAdapter(dict[str, RecipeIndexEntry])

RecipeSearchIndex = dict[str, set[str]]

SectionIndex = dict[str, SectionTitle]
SectionIndexAdapter = TypeAdapter(SectionIndex)


def deduplicate_recipes(recipes: list[Recipe]) -> list[Recipe]:
    """Deduplicate recipes by slug, keeping the first occurrence."""
    recipe_index: dict[str, Recipe] = {}
    for recipe in recipes:
        if recipe.slug in recipe_index:
            duplicate_recipe = recipe_index.pop(recipe.slug)
            if not (recipe.subtitle_or_note and duplicate_recipe.subtitle_or_note):
                raise ValueError(
                    f"Duplicate recipe slug '{recipe.slug}' found with missing subtitle/note in one of the recipes, so cannot disambiguate."
                )
            recipe.title = f"{recipe.title} ({recipe.subtitle_or_note})"
            recipe.subtitle_or_note = None
            duplicate_recipe.title = (
                f"{duplicate_recipe.title} ({duplicate_recipe.subtitle_or_note})"
            )
            duplicate_recipe.subtitle_or_note = None
            recipe_index[duplicate_recipe.slug] = duplicate_recipe
        recipe_index[recipe.slug] = recipe
    return list(recipe_index.values())


def prepare_frontend_data(
    full_data_path: Annotated[
        Path, typer.Argument(..., help="Path to full YAML data file.")
    ],
    output_folder: Annotated[
        Path, typer.Argument(..., help="Folder to output the compiled frontend data")
    ],
):
    """Prepares files to be read by the frontend:
    - JSON recipe slug index
    - JSON recipe search index
    - Sections index JSON
    - Separate markdown files for each recipe text
    - Separate markdown files for introduction and acknowledgements
    """
    if output_folder.is_file():
        raise ValueError(f"Output folder {output_folder} is a file, not a folder.")
    output_folder.mkdir(parents=True, exist_ok=True)
    with full_data_path.open() as f:
        full_data = FullCookbookData.model_validate(yaml.safe_load(f))
    recipes = deduplicate_recipes(full_data.recipes)
    recipe_slug_index: RecipeSlugIndex = {
        r.slug: RecipeIndexEntry.model_validate(r.model_dump()) for r in recipes
    }
    recipe_search_index: RecipeSearchIndex = {}
    for recipe in recipes:
        for keyword in [recipe.title.lower(), *recipe.keywords]:
            slug_list = recipe_search_index.setdefault(keyword, set())
            slug_list.add(recipe.slug)
    frozen_recipe_search_index = {
        key: sorted(slugs) for key, slugs in recipe_search_index.items()
    }
    section_index = {s.slug: s for s in full_data.sections}

    slug_index_file = output_folder / "recipe_slug_index.json"
    recipe_search_index_file = output_folder / "recipe_search_index.json"
    section_index_file = output_folder / "section_index.json"
    introduction_file = output_folder / "introduction.md"
    acknowledgements_file = output_folder / "acknowledgements.md"
    recipe_folder = output_folder / "recipes"
    recipe_folder.mkdir(exist_ok=True)

    slug_index_file.write_bytes(RecipeSlugIndexAdapter.dump_json(recipe_slug_index))
    recipe_search_index_file.write_text(
        json.dumps(frozen_recipe_search_index, ensure_ascii=False, sort_keys=True)
    )
    section_index_file.write_bytes(SectionIndexAdapter.dump_json(section_index))
    introduction_file.write_text(full_data.introduction)
    acknowledgements_file.write_text(full_data.acknowledgements)

    for recipe in recipes:
        recipe_file = recipe_folder / f"{recipe.slug}.md"
        recipe_file.write_text(recipe.text)


if __name__ == "__main__":
    typer.run(prepare_frontend_data)
