import json
import re
from pathlib import Path
from typing import Annotated

import typer
from yaml import safe_dump_all

from scripts.lib.models import (
    FrontmatterRaw,
    IndexRaw,
    RecipeRaw,
    SectionTitle,
    cookbook_adapter,
)

PAGE_MARKER_PATTERN = re.compile(
    r"\s*<!-- End of page index (\d+)(?: \| footer page: (\S+))? -->\s*",
)

SECTION_TITLE_PATTERN = re.compile(r"(?:#+ )?SECTION (\d+)")

RECIPE_TITLE_PATTERN = re.compile(r"# [A-Z]+")


def strip_markdown_heading_markers(text: str) -> str:
    """Remove markdown heading makrer from the start a string."""
    return re.sub(r"^#+\s*", "", text.strip())


def compress_title_lines(text: str) -> str:
    lines = [
        strip_markdown_heading_markers(line)
        for line in text.splitlines()
        if line.strip()
    ]
    return " ".join(lines)


def parse_markdown_file(
    markdown_file: Annotated[
        Path, typer.Argument(help="Path to the markdown file to be processed")
    ],
    output_yaml_file: Annotated[
        Path, typer.Argument(help="Path to the output YAML file")
    ],
) -> None:
    markdown_text = markdown_file.read_text()
    split_pages = re.split(PAGE_MARKER_PATTERN, markdown_text)
    typer.echo(f"Found {len(split_pages) // 3} pages in the markdown file.")
    page_texts = [page.strip() for page in split_pages[0::3]]
    page_indices = [int(i) for i in split_pages[1::3]]
    footer_pages = split_pages[2::3]
    try:
        main_section_start = footer_pages.index("1")
    except ValueError:
        raise ValueError("Footer page '1' not found in the markdown file.")
    typer.echo(f"Main section starts at page index {main_section_start}.")
    try:
        index_start = main_section_start + [
            page_text.startswith("# INDEX")
            for page_text in page_texts[main_section_start:]
        ].index(True)
    except ValueError:
        raise ValueError("Index section not found in the markdown file.")
    frontmatter_part = FrontmatterRaw(
        start_index=0,
        end_index=main_section_start - 1,
        footer_pages=footer_pages[0:main_section_start],
        text="\n\n".join(page_texts[0:main_section_start]),
    )
    index_part = IndexRaw(
        start_index=index_start,
        end_index=len(page_texts) - 1,
        footer_pages=footer_pages[index_start:],
        text="\n\n".join(page_texts[index_start:]),
    )
    typer.echo(f"Index section starts at page index {index_start}.")
    section_titles: dict[int, SectionTitle] = {}
    index_to_section_number: dict[int, int] = {}
    skip_pages: set[int] = set()
    # Find section breaks and record pages that should be blank
    current_section: int | None = None
    for page_text, page_index, page_footer in zip(
        page_texts[main_section_start:index_start],
        page_indices[main_section_start:index_start],
        footer_pages[main_section_start:index_start],
    ):
        section_match = SECTION_TITLE_PATTERN.match(page_text)
        if section_match:
            current_section = int(section_match.group(1))
            section_titles[current_section] = SectionTitle(
                start_index=page_index,
                end_index=page_index,
                footer_pages=[page_footer],
                title=compress_title_lines(
                    page_text.removeprefix(section_match.group(0)).title()
                ),
                section=current_section,
            )
            skip_pages.add(page_index)
            skip_pages.add(page_index + 1)
            if page_index != main_section_start:
                skip_pages.add(page_index - 1)
        if current_section is not None:
            index_to_section_number[page_index] = current_section
    typer.echo(f"Found {len(section_titles)} section titles in the main section.")
    main_parts: list[SectionTitle | RecipeRaw] = list(section_titles.values())
    current_recipe: RecipeRaw | None = None
    # cycle through again to get recipes
    for page_text, page_index, page_footer in zip(
        page_texts[main_section_start:index_start],
        page_indices[main_section_start:index_start],
        footer_pages[main_section_start:index_start],
    ):
        if page_index in skip_pages:
            continue
        recipe_start_match = RECIPE_TITLE_PATTERN.match(page_text)
        if recipe_start_match is None:
            if current_recipe is None:
                raise ValueError(
                    f"Did not find recipe start on first main page ({page_index})"
                )
            else:
                # Expand the current recipe with this page's text
                # Keep "end_index" updated so that it is correct at end of iteration or when starting a new recipe
                current_recipe.text += "\n" + page_text
                current_recipe.end_index = page_index
                current_recipe.footer_pages.append(page_footer)
        else:
            if current_recipe is not None:
                main_parts.append(current_recipe)
            # start new recipe
            title_part, _ = page_text.split("\n\n", 1)
            current_recipe = RecipeRaw(
                start_index=page_index,
                end_index=page_index,
                footer_pages=[page_footer],
                title=compress_title_lines(title_part),
                section=index_to_section_number[page_index],
                text=page_text,
            )
    all_parts = [frontmatter_part, *main_parts, index_part]
    all_parts_serialized = json.loads(cookbook_adapter.dump_json(all_parts))

    # Save yaml documents
    with output_yaml_file.open("w", encoding="utf-8") as f:
        safe_dump_all(all_parts_serialized, f, sort_keys=False, allow_unicode=True)


if __name__ == "__main__":
    typer.run(parse_markdown_file)
