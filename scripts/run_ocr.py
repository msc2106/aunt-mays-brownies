import base64
from io import BytesIO
from pathlib import Path
from typing import Annotated

import typer
from mistralai.client import Mistral
from mistralai.client.models.ocrresponse import OCRPageObject, OCRResponse
from pydantic import TypeAdapter
from pypdf import PdfWriter

mistral = Mistral()

pages_adapter = TypeAdapter(list[OCRPageObject])


def pdf_pages_subset(pdf_file: Path, start: int, end_ex: int) -> bytes:
    """Extract a subset of pages from a PDF file.

    Args:
        pdf_files (Path): Path to the PDF file.
        start_page (int): The starting page number (1-indexed).
        end_page_ex (int): The ending page number (exclusive, 1-indexed).

    Returns:
        bytes: The bytes of the new PDF containing only the specified pages.
    """

    writer = PdfWriter()

    writer.append(pdf_file, pages=(start, end_ex))

    with BytesIO() as output_stream:
        writer.write(output_stream)
        return output_stream.getvalue()


def encode_pdf_to_base64(pdf_path: Path, max_pages: int | None = None) -> str:
    """Encode the contents of a PDF file to a base64 string.

    Reads the raw bytes of the file and converts them to an ASCII-safe
    base64 string that can be embedded in a JSON request body.
    """
    try:
        pdf_data = (
            Path(pdf_path).read_bytes()
            if max_pages is None
            else pdf_pages_subset(pdf_path, 0, max_pages)
        )
        return base64.b64encode(pdf_data).decode("utf-8")
    except FileNotFoundError:
        typer.echo(f"File not found: {pdf_path}")
        raise
    except OSError as e:
        typer.echo(f"Error reading file {pdf_path}: {e}")
        raise
    except Exception as e:
        typer.echo(f"Error encoding PDF to base64: {e}")
        raise


def run_ocr(
    pdf_path: Annotated[
        Path, typer.Argument(help="Path to the PDF file to be processed")
    ],
    output_path: Annotated[Path, typer.Argument(help="Path to the output folder")],
    test_run: Annotated[
        bool,
        typer.Option("--test-run", "-t", help="If true, runs on only first 10 pages"),
    ] = False,
):
    """Run OCR on a PDF file and save the output as a markdown file.

    This function reads a PDF file, encodes it to base64, sends it to the Mistral OCR service,
    and writes the resulting markdown text to an output file.
    """
    if output_path.is_file():
        raise typer.BadParameter(
            f"The specified PDF path is a file, not a directory: {pdf_path}"
        )
    output_path.mkdir(parents=True, exist_ok=True)
    raw_result_path = output_path / "raw_pages.json"
    markdown_path = output_path / "paginated_markdown.md"
    try:
        # Encode the PDF to base64
        pdf_base64 = encode_pdf_to_base64(pdf_path, max_pages=10 if test_run else None)

        # Send the base64-encoded PDF to the Mistral OCR service
        response: OCRResponse = mistral.ocr.process(
            model="mistral-ocr-latest",
            document={
                "type": "document_url",
                "document_url": f"data:application/pdf;base64,{pdf_base64}",
            },
            extract_footer=True,
        )
        raw_result_path.write_bytes(pages_adapter.dump_json(response.pages))
        typer.echo(f"Raw OCR pages saved to {raw_result_path}")
    except Exception as e:
        typer.echo(f"Error during OCR processing: {e}")
        raise
    page_text_list: list[str] = []
    for page in response.pages:
        footer_page = f" | footer page: {page.footer}" if page.footer else ""
        end_page_comment = f"<!-- End of page index {page.index}{footer_page} -->"
        page_text = page.markdown.strip() + "\n\n" + end_page_comment
        page_text_list.append(page_text)
    full_markdown_text = "\n\n".join(page_text_list)
    markdown_path.write_text(full_markdown_text, encoding="utf-8")
    typer.echo(
        f"Wrote {len(response.pages)} pages with {len(full_markdown_text)} characters of markdown to {markdown_path}"
    )


if __name__ == "__main__":
    typer.run(run_ocr)
