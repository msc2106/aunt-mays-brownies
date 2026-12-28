from typing import Annotated, Literal

from mistralai.client.models.ocrresponse import OCRPageObject
from pydantic import BaseModel, Discriminator, TypeAdapter

pages_adapter = TypeAdapter(list[OCRPageObject])


class CookbookBase(BaseModel):
    start_index: int
    end_index: int
    footer_pages: list[str | int | None]


class Corrections(CookbookBase):
    kind: Literal["corrections"] = "corrections"
    corrections: dict[int, str]


class SectionTitle(CookbookBase):
    kind: Literal["section_title"] = "section_title"
    title: str
    section: int


class FrontmatterRaw(CookbookBase):
    kind: Literal["frontmatter"] = "frontmatter"
    text: str


class RecipeRaw(CookbookBase):
    kind: Literal["recipe"] = "recipe"
    section: int
    title: str
    text: str


class IndexRaw(CookbookBase):
    kind: Literal["index"] = "index"
    text: str


CookbookRaw = FrontmatterRaw | RecipeRaw | SectionTitle | IndexRaw

cookbook_adapter = TypeAdapter(list[Annotated[CookbookRaw, Discriminator("kind")]])


class TextSections(BaseModel):
    introduction: str
    acknowledgements: str


class IngredientItem(BaseModel):
    item: str
    quantity: int | float
    unit: str | None
    notes: str | None = None


class Recipe(BaseModel):
    title: str
    slug: str
    subtitle_or_note: str | None
    section: int
    ingredients: list[IngredientItem]
    text: str
    keywords: list[str] = []
