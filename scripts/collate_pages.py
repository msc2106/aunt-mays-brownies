import re
from pathlib import Path
from typing import Annotated, Literal

import pypdf
import typer

PART_FILENAME_PATTERN = re.compile(r"part-(\d+)-(back|front)\.pdf")


def collate_pages(
    pages_folder: Annotated[
        Path,
        typer.Argument(..., help="Path to the folder containing the pages to collate"),
    ],
    output_path: Annotated[
        Path,
        typer.Argument(
            ..., help="Path to the output file where the collated pages will be saved"
        ),
    ],
):
    files: dict[int, dict[Literal["front", "back"], Path]] = {}
    for filename in pages_folder.iterdir():
        match = PART_FILENAME_PATTERN.match(filename.name)
        if not match:
            raise ValueError(f"Invalid filename: {filename.name}")

        part_number = int(match.group(1))
        side = match.group(2)
        if side not in ("front", "back"):
            raise ValueError(f"Invalid side: {side}")
        part_dict = files.setdefault(part_number, {})
        if side in part_dict:
            raise ValueError(f"Duplicate side '{side}' for part {part_number}")
        part_dict[side] = filename
    if not all(
        "front" in part_dict and "back" in part_dict for part_dict in files.values()
    ):
        raise ValueError("Missing front or back page for some parts")
    collated = pypdf.PdfWriter()
    for part_number in sorted(files.keys()):
        part_dict = files[part_number]
        front_path = part_dict["front"]
        back_path = part_dict["back"]
        typer.echo(f"Collating part {part_number}: {front_path} + {back_path}")
        front_pdf = pypdf.PdfReader(front_path)
        back_pdf = pypdf.PdfReader(back_path)
        if front_pdf.get_num_pages() != back_pdf.get_num_pages():
            raise ValueError(
                f"Front and back pages for part {part_number} have different number of pages"
            )
        for front_page, back_page in zip(front_pdf.pages, reversed(back_pdf.pages)):
            collated.add_page(front_page)
            collated.add_page(back_page)
    for page in collated.pages:
        page.mediabox.bottom = page.mediabox.top // 2
        page.rotate(270)
    collated.write(output_path)


if __name__ == "__main__":
    typer.run(collate_pages)
