from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".tools" / "pymupdf"))

import fitz


def remove_clipped_image_block(lines: list[str], image_name: str) -> None:
    image_index = lines.index(f"/{image_name} Do")
    block_start = image_index - 6
    block_end = image_index + 3
    block = lines[block_start:block_end]

    if not (
        block[0] == "q"
        and block[2] == "W n"
        and block[3] == "q"
        and block[4] == "/GS0 gs"
        and block[5].endswith(" cm")
        and block[6] == f"/{image_name} Do"
        and block[7:] == ["Q", "Q"]
    ):
        raise RuntimeError(f"The Illustrator {image_name} image block changed")

    del lines[block_start:block_end]


def namespace_svg_ids(svg: str, prefix: str) -> str:
    ids = set(re.findall(r'\bid="([^"]+)"', svg))
    if not ids:
        raise RuntimeError("The extracted Illustrator SVG contains no reusable IDs")

    reference_pattern = re.compile(
        r'#(' + '|'.join(re.escape(value) for value in sorted(ids, key=len, reverse=True)) + r')(?=[)"\'])'
    )
    svg = reference_pattern.sub(lambda match: f"#{prefix}{match.group(1)}", svg)

    for value in ids:
        svg = svg.replace(f'id="{value}"', f'id="{prefix}{value}"')

    return svg


source_path = ROOT / "output" / "artist-mockup" / "layer-105.pdf"
asset_path = ROOT / "src" / "assets" / "kiku" / "kiku-overlay-vectors.svg"

document = fitz.open(source_path)
page = document[0]
content_xref = page.get_contents()[0]
lines = page.read_contents().decode("latin1").splitlines()

start = lines.index("0 TL/Fm38 Do") - 5
end = lines.index("0 TL/Fm51 Do") + 2

if lines[start] != "q" or lines[end - 1] != "Q":
    raise RuntimeError("The Illustrator overlay group boundaries changed")

overlay_lines = lines[start:end]
remove_clipped_image_block(overlay_lines, "Im3")
remove_clipped_image_block(overlay_lines, "Im4")

overlay_content = "\n".join([*overlay_lines, "Q"])
document.update_stream(content_xref, overlay_content.encode("latin1"))

isolated_pdf = ROOT / "output" / "artist-mockup" / "kiku-overlay-isolated.pdf"
document.save(isolated_pdf)
document.close()

isolated_document = fitz.open(isolated_pdf)
svg = isolated_document[0].get_svg_image(text_as_path=True)
isolated_document.close()

svg = namespace_svg_ids(svg, "kiku-overlay-")
asset_path.write_text(svg, encoding="utf8")
