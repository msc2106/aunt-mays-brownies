import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

import typer
from pydantic_ai import Agent, RunContext
from yaml import safe_load_all

from scripts.lib.models import (
    CookbookRaw,
    FrontmatterRaw,
    FullCookbookData,
    IngredientItem,
    Recipe,
    RecipeRaw,
    SectionTitle,
    TextSections,
    cookbook_adapter,
    dump_pydantic_to_yaml,
)

MODEL = "mistral:mistral-5-flash"
PROMPTS_FOLDER = Path(__file__).parent.parent / "prompts"
FRONTMATTER_INSTRUCTIONS = (
    PROMPTS_FOLDER / "frontmatter_extraction_instructions.md"
).read_text()
RECIPE_INSTRUCTIONS = (PROMPTS_FOLDER / "recipe_cleanup_instructions.md").read_text()
MAX_CONCURRENT_CALLS = 15


@dataclass
class RecipeCleanupDeps:
    section_slug: str
    corrections: str

    @classmethod
    def deps_maker(cls, corrections: str) -> Callable[[str], "RecipeCleanupDeps"]:
        def make_deps(section_slug: str) -> RecipeCleanupDeps:
            return cls(section_slug=section_slug, corrections=corrections)

        return make_deps


def cleaned_recipe(
    ctx: RunContext[RecipeCleanupDeps],
    title: str,
    slug: str,
    subtitle_or_note: str | None,
    text: str,
    ingredients: list[IngredientItem],
    keywords: list[str],
) -> Recipe:
    return Recipe(
        title=title,
        slug=slug,
        subtitle_or_note=subtitle_or_note,
        section=ctx.deps.section_slug,
        text=text,
        ingredients=ingredients,
        keywords=keywords,
    )


recipe_agent = Agent(
    MODEL,
    output_type=cleaned_recipe,
    deps_type=RecipeCleanupDeps,
    instructions=RECIPE_INSTRUCTIONS,
)

frontmatter_agent = Agent(
    MODEL,
    output_type=TextSections,
    deps_type=None,
    instructions=FRONTMATTER_INSTRUCTIONS,
)


@recipe_agent.instructions
def corrections_instructions(ctx: RunContext[RecipeCleanupDeps]) -> str:
    return "\n\n".join(
        [
            "# Corrections",
            "The following text identifies pages from the original in which details should be adjusted. Note that these are usually not wholesale replacements of existing recipe steps.",
            ctx.deps.corrections,
        ]
    )


def run_llm_cleanup(
    parsed_cookbook_yaml: Annotated[
        Path, typer.Argument(help="Path to the parsed cookbook YAML file")
    ],
    output_yaml_file: Annotated[
        Path, typer.Argument(help="Path to the output YAML file")
    ],
    revalidate: Annotated[
        bool,
        typer.Option(
            "--revalidate", help="Only revalidate the output cookbook YAML file"
        ),
    ] = False,
):
    if revalidate:
        return
    with parsed_cookbook_yaml.open() as f:
        cookbook_data = cookbook_adapter.validate_python(safe_load_all(f))
    cleaned_data = asyncio.run(llm_cleanup(cookbook_data))
    dump_pydantic_to_yaml(cleaned_data, output_yaml_file)


async def llm_cleanup(data_in: list[CookbookRaw]) -> FullCookbookData:
    frontmatter_raw = [item for item in data_in if isinstance(item, FrontmatterRaw)]
    recipes_in = [item for item in data_in if isinstance(item, RecipeRaw)]
    sections = [item for item in data_in if isinstance(item, SectionTitle)]
    # parse frontmatter first to get corrections
    frontmatter_result = await frontmatter_agent.run(
        "\n\n".join(f.text for f in frontmatter_raw)
    )
    frontmatter = frontmatter_result.output
    typer.echo("Frontmatter processing done")
    deps_maker = RecipeCleanupDeps.deps_maker(frontmatter.corrections)
    sem = asyncio.Semaphore(MAX_CONCURRENT_CALLS)

    to_process = len(recipes_in)
    processed = 0

    async def run_with_limit(recipe: RecipeRaw) -> Recipe:
        nonlocal processed
        async with sem:
            result = await recipe_agent.run(
                recipe.text,
                deps=deps_maker(recipe.section),
            )
        processed += 1
        typer.echo(f"Processed {processed}/{to_process} recipes")
        return result.output

    async with asyncio.TaskGroup() as tg:
        recipe_tasks = [tg.create_task(run_with_limit(recipe)) for recipe in recipes_in]
    recipes = [task.result() for task in recipe_tasks]

    return FullCookbookData(
        introduction=frontmatter.introduction,
        acknowledgements=frontmatter.acknowledgements,
        corrections=frontmatter.corrections,
        sections=sections,
        recipes=recipes,
    )


if __name__ == "__main__":
    typer.run(run_llm_cleanup)
