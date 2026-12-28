import json
from collections.abc import Sequence
from pathlib import Path
from typing import Annotated, Literal

from mistralai.client.models.ocrresponse import OCRPageObject
from pydantic import BaseModel, Discriminator, Field, TypeAdapter, field_validator
from yaml import safe_dump, safe_dump_all

pages_adapter = TypeAdapter(list[OCRPageObject])


class CookbookBase(BaseModel):
    start_index: int
    end_index: int
    footer_pages: list[str | int | None]


class SectionTitle(CookbookBase):
    kind: Literal["section_title"] = "section_title"
    title: str
    slug: str
    section: int


class FrontmatterRaw(CookbookBase):
    kind: Literal["frontmatter"] = "frontmatter"
    text: str


class RecipeRaw(CookbookBase):
    kind: Literal["recipe"] = "recipe"
    section: str
    title: str
    text: str


class IndexRaw(CookbookBase):
    kind: Literal["index"] = "index"
    text: str


CookbookRaw = FrontmatterRaw | RecipeRaw | SectionTitle | IndexRaw

cookbook_adapter = TypeAdapter(list[Annotated[CookbookRaw, Discriminator("kind")]])


class TextSections(BaseModel):
    """Represents the frontmatter text sections extracted from the scans of the cookbook."""

    introduction: str = Field(..., min_length=1)
    acknowledgements: str = Field(..., min_length=1)
    corrections: str = Field(..., min_length=1)


class IngredientItem(BaseModel):
    item: str
    quantity: int | float | None
    unit: str | None
    notes: str | None = None


class RecipeIndexEntry(BaseModel):
    title: str
    slug: str = Field(..., max_length=64, pattern=r"[a-z\-]+")
    section: str
    keywords: list[str] = []
    subtitle_or_note: str | None


class Recipe(RecipeIndexEntry):
    ingredients: list[IngredientItem]
    text: str

    @field_validator("text", mode="after")
    @classmethod
    def checking_extra_line(cls, value: str) -> str:
        """Check for extra line breaks in the recipe text."""
        if "\n\n\n" in value:
            raise ValueError(
                "Recipe text contains extra line breaks (i.e. at least one instance of 3 line breaks in a row)."
            )
        return value


class FullCookbookData(TextSections):
    sections: list[SectionTitle]
    recipes: list[Recipe]


def dump_pydantic_to_yaml[T](
    data: BaseModel | T,
    save_path: Path,
    adapter: TypeAdapter[T] | None = None,
    as_documents: bool = False,
):
    """Dumps data to a YAML file by passing through JSON and reading in with Python's `yaml` library. If `data` is not a Pydantic model, must provide a matching type adapter for the data type."""
    if isinstance(data, BaseModel):
        json_data = data.model_dump_json()
    elif adapter is not None:
        json_data = adapter.dump_json(data)
    else:
        raise ValueError(
            "Data is not a Pydantic model and no adapter was provided for dumping."
        )
    yaml_compatible = json.loads(json_data)
    with save_path.open("w", encoding="utf-8") as f:
        if as_documents and isinstance(yaml_compatible, Sequence):
            safe_dump_all(
                yaml_compatible,
                f,
                sort_keys=False,
                allow_unicode=True,
                width=float("inf"),
            )
        else:
            safe_dump(
                yaml_compatible,
                f,
                sort_keys=False,
                allow_unicode=True,
                width=float("inf"),
            )
