#!/usr/bin/env python3
"""Generate the complete 72-card art set from the 19 ordered source images."""

from __future__ import annotations

import csv
import json
import math
import re
import shutil
import sys
from pathlib import Path
from typing import Any, Iterable, Sequence

from PIL import Image, ImageDraw, ImageFont


if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")


ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "卡牌美术"
DATA_FILE = Path(__file__).with_name("card_data.json")
OUTPUT_DIR = ROOT / "output_cards"

CARD_SIZE = (768, 1024)
EXPECTED_CARD_COUNT = 72
EXPECTED_VARIANT_COUNT = 22
EXPECTED_SOURCE_COUNT = 19
MANIFEST_FIELDS = [
    "id",
    "card_name",
    "variant",
    "cost",
    "type",
    "meta_value",
    "main_text",
    "effect_text",
    "flavor_text",
    "source_art",
    "output_file",
]

SOURCE_LABELS = [
    ("恒星广播", "合作"),
    ("恒星广播", "伪装"),
    ("宇宙广播", "合作"),
    ("宇宙广播", "伪装"),
    ("超距广播", "合作"),
    ("超距广播", "伪装"),
    ("热核打击", None),
    ("光粒打击", None),
    ("湮灭打击", None),
    ("降维打击", None),
    ("量子幽灵", None),
    ("掩体星环", None),
    ("光速飞船", None),
    ("监听基地", None),
    ("聚变反应堆", None),
    ("反物质引擎", None),
    ("戴森球", None),
    ("太阳能阵列", None),
    ("科技锁死", None),
]

FONT_BOLD_CANDIDATES = [
    Path(r"C:\Windows\Fonts\msyhbd.ttc"),
    Path(r"C:\Windows\Fonts\simhei.ttf"),
    Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"),
    Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
]
FONT_REGULAR_CANDIDATES = [
    Path(r"C:\Windows\Fonts\msyh.ttc"),
    Path(r"C:\Windows\Fonts\msyhl.ttc"),
    Path(r"C:\Windows\Fonts\simhei.ttf"),
    Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
]

TYPE_ACCENTS = {
    "broadcast": (83, 220, 240, 225),
    "strike": (245, 178, 104, 230),
    "build": (154, 225, 235, 225),
}


def resolve_font(candidates: Sequence[Path]) -> Path:
    for path in candidates:
        if path.is_file():
            return path
    raise FileNotFoundError(
        "未找到支持中文的字体；请安装微软雅黑、黑体或 Noto Sans CJK SC"
    )


BOLD_FONT_PATH = resolve_font(FONT_BOLD_CANDIDATES)
REGULAR_FONT_PATH = resolve_font(FONT_REGULAR_CANDIDATES)


def load_font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(path), size=size)


def load_records() -> list[dict[str, Any]]:
    with DATA_FILE.open("r", encoding="utf-8") as handle:
        records = json.load(handle)

    if not isinstance(records, list):
        raise AssertionError("card_data.json 顶层必须是数组")
    if len(records) != EXPECTED_VARIANT_COUNT:
        raise AssertionError(
            f"卡牌变体必须为 {EXPECTED_VARIANT_COUNT}，实际为 {len(records)}"
        )

    required = {
        "code",
        "card_name",
        "variant",
        "count",
        "cost",
        "type",
        "meta",
        "main_text",
        "effect_text",
        "flavor_text",
        "source_index",
    }
    codes: set[str] = set()
    total = 0
    for record in records:
        missing = required.difference(record)
        if missing:
            raise AssertionError(f"卡牌数据缺少字段：{sorted(missing)}")
        if record["code"] in codes:
            raise AssertionError(f"重复卡牌 code：{record['code']}")
        codes.add(record["code"])
        if record["type"] not in TYPE_ACCENTS:
            raise AssertionError(f"未知卡牌类型：{record['type']}")
        if not isinstance(record["count"], int) or record["count"] <= 0:
            raise AssertionError(f"{record['code']} 的 count 必须为正整数")
        if not isinstance(record["cost"], int) or record["cost"] < 0:
            raise AssertionError(f"{record['code']} 的 cost 必须为非负整数")

        source_index = record["source_index"]
        if not isinstance(source_index, int) or not 1 <= source_index <= 19:
            raise AssertionError(f"{record['code']} 的 source_index 无效")
        expected_name, expected_variant = SOURCE_LABELS[source_index - 1]
        if record["card_name"] != expected_name:
            raise AssertionError(
                f"{record['code']} 的源图槽位 {source_index} 应对应 {expected_name}"
            )
        if expected_variant and record["variant"] != expected_variant:
            raise AssertionError(
                f"{record['code']} 的源图槽位 {source_index} 应对应 {expected_variant}"
            )
        if record["type"] == "build" and record["meta"]:
            raise AssertionError(f"建设牌 {record['code']} 不应包含 meta 数值")
        if record["type"] == "broadcast" and not record["main_text"]:
            raise AssertionError(f"广播牌 {record['code']} 缺少合作/伪装主文本")
        if record["type"] != "broadcast" and not record["effect_text"]:
            raise AssertionError(f"非广播牌 {record['code']} 缺少效果文本")
        total += record["count"]

    if total != EXPECTED_CARD_COUNT:
        raise AssertionError(
            f"卡牌总数必须为 {EXPECTED_CARD_COUNT}，实际为 {total}"
        )
    return records


def ordered_source_images() -> list[Path]:
    paths = [
        path
        for path in ART_DIR.iterdir()
        if path.is_file() and path.suffix.lower() in {".png", ".jpg", ".jpeg"} and "22_" not in path.name and "23_" not in path.name
    ]
    paths.sort(key=lambda path: (path.stat().st_mtime_ns, path.name))
    if len(paths) != EXPECTED_SOURCE_COUNT:
        raise AssertionError(
            f"底图必须正好 {EXPECTED_SOURCE_COUNT} 张，实际为 {len(paths)}"
        )

    for index, path in enumerate(paths, start=1):
        with Image.open(path) as image:
            width, height = image.size
        if width * 4 != height * 3:
            raise AssertionError(
                f"第 {index} 张底图不是 3:4：{path.name} ({width}x{height})"
            )
    return paths


def add_vertical_gradient(
    image: Image.Image,
    top: int,
    bottom: int,
    alpha_start: int,
    alpha_end: int,
) -> None:
    width = image.width
    height = bottom - top
    mask = Image.new("L", (width, height))
    mask_draw = ImageDraw.Draw(mask)
    denominator = max(height - 1, 1)
    for y in range(height):
        alpha = round(alpha_start + (alpha_end - alpha_start) * y / denominator)
        mask_draw.line((0, y, width, y), fill=alpha)
    shade = Image.new("RGBA", (width, height), (0, 4, 12, 255))
    shade.putalpha(mask)
    image.alpha_composite(shade, (0, top))


def add_readability_overlays(image: Image.Image) -> None:
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    add_vertical_gradient(overlay, 0, 292, 172, 0)
    add_vertical_gradient(overlay, 742, image.height, 0, 190)
    image.alpha_composite(overlay)


def wrap_paragraph(
    draw: ImageDraw.ImageDraw,
    paragraph: str,
    font: ImageFont.FreeTypeFont,
    max_width: int,
    stroke_width: int,
) -> list[str]:
    if not paragraph:
        return [""]
    lines: list[str] = []
    current = ""
    for char in paragraph:
        candidate = current + char
        bbox = draw.textbbox(
            (0, 0), candidate, font=font, stroke_width=stroke_width
        )
        if current and bbox[2] - bbox[0] > max_width:
            lines.append(current.rstrip())
            current = char.lstrip()
        else:
            current = candidate
    lines.append(current.rstrip())
    return lines


def fit_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    font_path: Path,
    box: tuple[int, int, int, int],
    start_size: int,
    min_size: int,
    stroke_width: int,
    line_spacing: float,
) -> tuple[str, ImageFont.FreeTypeFont, int, tuple[int, int, int, int]]:
    box_width = box[2] - box[0]
    box_height = box[3] - box[1]
    for size in range(start_size, min_size - 1, -1):
        font = load_font(font_path, size)
        lines: list[str] = []
        for paragraph in text.split("\n"):
            lines.extend(
                wrap_paragraph(draw, paragraph, font, box_width, stroke_width)
            )
        wrapped = "\n".join(lines)
        spacing = max(1, round(size * (line_spacing - 1.0)))
        bbox = draw.multiline_textbbox(
            (0, 0),
            wrapped,
            font=font,
            spacing=spacing,
            align="center",
            stroke_width=stroke_width,
        )
        if bbox[2] - bbox[0] <= box_width and bbox[3] - bbox[1] <= box_height:
            return wrapped, font, spacing, bbox
    raise AssertionError(f"文本无法放入指定区域：{text}")


def draw_fitted_centered(
    draw: ImageDraw.ImageDraw,
    text: str,
    font_path: Path,
    box: tuple[int, int, int, int],
    start_size: int,
    min_size: int,
    fill: tuple[int, int, int, int],
    stroke_width: int,
    stroke_fill: tuple[int, int, int, int],
    line_spacing: float = 1.25,
) -> tuple[int, int, int, int]:
    wrapped, font, spacing, bbox = fit_text(
        draw,
        text,
        font_path,
        box,
        start_size,
        min_size,
        stroke_width,
        line_spacing,
    )
    center_x = (box[0] + box[2]) / 2
    center_y = (box[1] + box[3]) / 2
    x = round(center_x - (bbox[0] + bbox[2]) / 2)
    y = round(center_y - (bbox[1] + bbox[3]) / 2)
    final_bbox = (
        x + bbox[0],
        y + bbox[1],
        x + bbox[2],
        y + bbox[3],
    )
    if not (
        final_bbox[0] >= box[0]
        and final_bbox[1] >= box[1]
        and final_bbox[2] <= box[2]
        and final_bbox[3] <= box[3]
    ):
        raise AssertionError(f"文本边界溢出：{text} -> {final_bbox}, box={box}")
    draw.multiline_text(
        (x, y),
        wrapped,
        font=font,
        fill=fill,
        spacing=spacing,
        align="center",
        stroke_width=stroke_width,
        stroke_fill=stroke_fill,
    )
    return final_bbox


def draw_energy_icon(draw: ImageDraw.ImageDraw, center: tuple[int, int]) -> None:
    x, y = center
    radius = 16
    points = [(x, y - radius), (x + radius, y), (x, y + radius), (x - radius, y)]
    draw.polygon(points, fill=(54, 225, 247, 255), outline=(1, 12, 18, 255), width=3)
    inset = 6
    inner = [(x, y - inset), (x + inset, y), (x, y + inset), (x - inset, y)]
    draw.line(inner + [inner[0]], fill=(210, 252, 255, 210), width=2)


def draw_broadcast_icon(draw: ImageDraw.ImageDraw, center: tuple[int, int]) -> None:
    x, y = center
    color = (238, 251, 255, 255)
    draw.ellipse((x - 3, y + 8, x + 3, y + 14), fill=color)
    draw.line((x, y + 8, x, y - 5), fill=color, width=3)
    for radius in (9, 15):
        draw.arc(
            (x - radius, y - radius, x + radius, y + radius),
            start=205,
            end=335,
            fill=color,
            width=3,
        )


def draw_strike_icon(draw: ImageDraw.ImageDraw, center: tuple[int, int]) -> None:
    x, y = center
    points: list[tuple[float, float]] = []
    for step in range(16):
        angle = -math.pi / 2 + step * math.pi / 8
        radius = 17 if step % 2 == 0 else 7
        points.append((x + math.cos(angle) * radius, y + math.sin(angle) * radius))
    draw.line(points + [points[0]], fill=(250, 248, 240, 255), width=3, joint="curve")
    draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(250, 205, 140, 255))


def draw_build_icon(draw: ImageDraw.ImageDraw, center: tuple[int, int]) -> None:
    x, y = center
    color = (240, 251, 252, 255)
    # Simplified diagonal engineering hammer.
    draw.line((x - 11, y + 13, x + 6, y - 7), fill=(5, 13, 18, 255), width=8)
    draw.line((x - 11, y + 13, x + 6, y - 7), fill=color, width=4)
    head = [(x - 1, y - 12), (x + 5, y - 18), (x + 17, y - 6), (x + 11, y)]
    draw.polygon(head, fill=(7, 18, 24, 255), outline=color)
    draw.line(head + [head[0]], fill=color, width=3, joint="curve")


def draw_top_info(draw: ImageDraw.ImageDraw, record: dict[str, Any]) -> None:
    black = (0, 3, 8, 225)
    draw.rounded_rectangle((20, 22, 142, 86), radius=16, fill=(0, 7, 14, 104))
    draw_energy_icon(draw, (50, 53))
    cost_box = (73, 27, 132, 80)
    draw_fitted_centered(
        draw,
        str(record["cost"]),
        BOLD_FONT_PATH,
        cost_box,
        start_size=42,
        min_size=34,
        fill=(244, 252, 255, 255),
        stroke_width=2,
        stroke_fill=black,
        line_spacing=1.0,
    )

    panel = (622, 22, 748, 86)
    draw.rounded_rectangle(panel, radius=16, fill=(0, 7, 14, 104))
    icon_center = (666, 53)
    if record["type"] == "broadcast":
        draw_broadcast_icon(draw, icon_center)
    elif record["type"] == "strike":
        draw_strike_icon(draw, icon_center)
    else:
        draw_build_icon(draw, (684, 54))

    if record["type"] != "build":
        meta_box = (697, 27, 739, 80)
        draw_fitted_centered(
            draw,
            str(record["meta"]),
            BOLD_FONT_PATH,
            meta_box,
            start_size=41,
            min_size=31,
            fill=(244, 252, 255, 255),
            stroke_width=2,
            stroke_fill=black,
            line_spacing=1.0,
        )


def draw_frame(draw: ImageDraw.ImageDraw, card_type: str) -> None:
    accent = TYPE_ACCENTS[card_type]
    draw.rounded_rectangle((4, 4, 763, 1019), radius=22, outline=accent, width=3)
    inner = (accent[0], accent[1], accent[2], 66)
    draw.rounded_rectangle((11, 11, 756, 1012), radius=18, outline=inner, width=1)


def draw_title(draw: ImageDraw.ImageDraw, record: dict[str, Any]) -> None:
    box = (92, 133, 676, 226)
    draw_fitted_centered(
        draw,
        record["card_name"],
        BOLD_FONT_PATH,
        box,
        start_size=50,
        min_size=38,
        fill=(244, 239, 212, 255),
        stroke_width=3,
        stroke_fill=(0, 3, 8, 235),
        line_spacing=1.0,
    )
    accent = TYPE_ACCENTS[record["type"]]
    draw.line((285, 225, 483, 225), fill=accent, width=2)


def add_main_panel(image: Image.Image, record: dict[str, Any]) -> None:
    """Composite the central readability plate without flattening it to opaque black."""
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    panel_draw = ImageDraw.Draw(overlay)
    accent = TYPE_ACCENTS[record["type"]]
    panel_draw.rounded_rectangle(
        (70, 296, 698, 528),
        radius=30,
        fill=(0, 4, 12, 112),
        outline=(accent[0], accent[1], accent[2], 104),
        width=2,
    )
    image.alpha_composite(overlay)


def draw_main_content(draw: ImageDraw.ImageDraw, record: dict[str, Any]) -> None:
    if record["type"] == "broadcast":
        text = record["main_text"]
        if record["variant"] == "合作":
            fill = (250, 238, 189, 255)
            stroke = (9, 17, 22, 242)
        else:
            fill = (225, 216, 255, 255)
            stroke = (37, 13, 62, 245)
        draw_fitted_centered(
            draw,
            text,
            BOLD_FONT_PATH,
            (92, 310, 676, 502),
            start_size=78,
            min_size=62,
            fill=fill,
            stroke_width=4,
            stroke_fill=stroke,
            line_spacing=1.0,
        )
    else:
        draw_fitted_centered(
            draw,
            record["effect_text"],
            BOLD_FONT_PATH,
            (92, 307, 676, 518),
            start_size=35 if "\n" not in record["effect_text"] else 31,
            min_size=23,
            fill=(246, 250, 251, 255),
            stroke_width=3,
            stroke_fill=(0, 3, 8, 236),
            line_spacing=1.25,
        )


def draw_flavor(draw: ImageDraw.ImageDraw, record: dict[str, Any]) -> None:
    draw_fitted_centered(
        draw,
        record["flavor_text"],
        REGULAR_FONT_PATH,
        (61, 842, 707, 985),
        start_size=35,
        min_size=28,
        fill=(226, 233, 236, 255),
        stroke_width=2,
        stroke_fill=(0, 3, 8, 230),
        line_spacing=1.2,
    )


def render_card(source: Path, record: dict[str, Any]) -> Image.Image:
    with Image.open(source) as original:
        image = original.convert("RGB").resize(CARD_SIZE, Image.Resampling.LANCZOS)
    image = image.convert("RGBA")
    add_readability_overlays(image)
    add_main_panel(image, record)
    draw = ImageDraw.Draw(image, "RGBA")
    draw_frame(draw, record["type"])
    draw_top_info(draw, record)
    draw_title(draw, record)
    draw_main_content(draw, record)
    draw_flavor(draw, record)
    if image.size != CARD_SIZE:
        raise AssertionError(f"渲染尺寸异常：{image.size}")
    return image.convert("RGB")


def reset_output_directory() -> None:
    if OUTPUT_DIR.exists():
        shutil.rmtree(OUTPUT_DIR)
    OUTPUT_DIR.mkdir(parents=True)


def generate_contact_sheet(
    records: list[dict[str, Any]], representative_files: dict[str, str]
) -> Path:
    unique_records = []
    seen_sources = set()
    for record in records:
        src_idx = record["source_index"]
        if src_idx not in seen_sources:
            seen_sources.add(src_idx)
            unique_records.append(record)

    columns = 4
    rows = math.ceil(len(unique_records) / columns)
    cell_width, cell_height = 248, 356
    sheet = Image.new(
        "RGB", (columns * cell_width, rows * cell_height), (8, 12, 18)
    )
    draw = ImageDraw.Draw(sheet)
    label_font = load_font(BOLD_FONT_PATH, 17)
    code_font = load_font(REGULAR_FONT_PATH, 12)

    for index, record in enumerate(unique_records):
        column = index % columns
        row = index // columns
        x = column * cell_width
        y = row * cell_height
        with Image.open(OUTPUT_DIR / representative_files[record["code"]]) as card:
            thumbnail = card.convert("RGB").resize((224, 299), Image.Resampling.LANCZOS)
        sheet.paste(thumbnail, (x + 12, y + 8))
        label = f"{record['card_name']} · {record['variant']}"
        label_bbox = draw.textbbox((0, 0), label, font=label_font)
        draw.text(
            (x + (cell_width - (label_bbox[2] - label_bbox[0])) / 2, y + 312),
            label,
            font=label_font,
            fill=(233, 240, 242),
        )
        code_bbox = draw.textbbox((0, 0), record["code"], font=code_font)
        draw.text(
            (x + (cell_width - (code_bbox[2] - code_bbox[0])) / 2, y + 337),
            record["code"],
            font=code_font,
            fill=(116, 189, 201),
        )

    output = OUTPUT_DIR / "card_contact_sheet.jpg"
    sheet.save(output, format="JPEG", quality=90, optimize=True, progressive=True)
    return output


def write_manifest(rows: Iterable[dict[str, Any]]) -> Path:
    output = OUTPUT_DIR / "card_manifest.csv"
    with output.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=MANIFEST_FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    return output


def write_art_map(mapping: dict[str, str]) -> Path:
    output = OUTPUT_DIR / "card_art_map.json"
    with output.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(mapping, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return output


def verify_outputs(records: list[dict[str, Any]]) -> dict[str, int]:
    name_pattern = re.compile(r"^\d{3}_.+_.+_\d{2}\.png$")
    png_files = sorted(OUTPUT_DIR.glob("*.png"))
    if len(png_files) != EXPECTED_CARD_COUNT:
        raise AssertionError(
            f"输出 PNG 必须正好 {EXPECTED_CARD_COUNT} 张，实际为 {len(png_files)}"
        )
    if any(not name_pattern.match(path.name) for path in png_files):
        invalid = [path.name for path in png_files if not name_pattern.match(path.name)]
        raise AssertionError(f"输出文件名不符合规范：{invalid}")

    for path in png_files:
        with Image.open(path) as image:
            if image.size != CARD_SIZE:
                raise AssertionError(f"输出尺寸错误：{path.name} -> {image.size}")
            if image.width * 4 != image.height * 3:
                raise AssertionError(f"输出比例不是 3:4：{path.name}")
            image.verify()

    manifest = OUTPUT_DIR / "card_manifest.csv"
    raw_manifest = manifest.read_bytes()
    if not raw_manifest.startswith(b"\xef\xbb\xbf"):
        raise AssertionError("card_manifest.csv 必须使用 UTF-8 BOM")
    with manifest.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames != MANIFEST_FIELDS:
            raise AssertionError(f"manifest 字段错误：{reader.fieldnames}")
        rows = list(reader)
    if len(rows) != EXPECTED_CARD_COUNT:
        raise AssertionError(f"manifest 行数错误：{len(rows)}")
    if [int(row["id"]) for row in rows] != list(range(1, 73)):
        raise AssertionError("manifest id 必须从 1 连续到 72")
    if {row["output_file"] for row in rows} != {path.name for path in png_files}:
        raise AssertionError("manifest 与输出 PNG 文件不一致")

    with (OUTPUT_DIR / "card_art_map.json").open("r", encoding="utf-8") as handle:
        art_map = json.load(handle)
    expected_codes = {record["code"] for record in records}
    if set(art_map) != expected_codes or len(art_map) != EXPECTED_VARIANT_COUNT:
        raise AssertionError("card_art_map.json 必须覆盖全部 22 个稳定 code")
    for code, filename in art_map.items():
        if not (OUTPUT_DIR / filename).is_file():
            raise AssertionError(f"card_art_map.json 引用了不存在的文件：{code}")

    contact_sheet = OUTPUT_DIR / "card_contact_sheet.jpg"
    with Image.open(contact_sheet) as sheet:
        sheet.verify()

    return {
        "cards": len(png_files),
        "variants": len(records),
        "sources": EXPECTED_SOURCE_COUNT,
        "manifest_rows": len(rows),
        "art_map_entries": len(art_map),
    }


def main() -> None:
    records = load_records()
    sources = ordered_source_images()
    reset_output_directory()

    manifest_rows: list[dict[str, Any]] = []
    representative_files: dict[str, str] = {}
    global_id = 1
    for record in records:
        source = sources[record["source_index"] - 1]
        for copy_index in range(1, record["count"] + 1):
            output_name = (
                f"{global_id:03d}_{record['card_name']}_{record['variant']}_{copy_index:02d}.png"
            )
            output = OUTPUT_DIR / output_name
            card = render_card(source, record)
            card.save(output, format="PNG", compress_level=7, optimize=True)
            representative_files.setdefault(record["code"], output_name)
            manifest_rows.append(
                {
                    "id": global_id,
                    "card_name": record["card_name"],
                    "variant": record["variant"],
                    "cost": record["cost"],
                    "type": record["type"],
                    "meta_value": record["meta"],
                    "main_text": record["main_text"],
                    "effect_text": record["effect_text"],
                    "flavor_text": record["flavor_text"],
                    "source_art": source.name,
                    "output_file": output_name,
                }
            )
            global_id += 1

    if global_id - 1 != EXPECTED_CARD_COUNT:
        raise AssertionError(f"实际生成数量错误：{global_id - 1}")
    write_manifest(manifest_rows)
    write_art_map(representative_files)
    generate_contact_sheet(records, representative_files)
    metrics = verify_outputs(records)

    source_summary = [
        f"{index:02d}. {SOURCE_LABELS[index - 1][0]}"
        + (
            f"-{SOURCE_LABELS[index - 1][1]}"
            if SOURCE_LABELS[index - 1][1]
            else ""
        )
        + f" <- {path.name}"
        for index, path in enumerate(sources, start=1)
    ]
    print("卡牌生成与校验完成")
    print(json.dumps(metrics, ensure_ascii=False, indent=2))
    print(f"字体（标题/效果）：{BOLD_FONT_PATH}")
    print(f"字体（描述）：{REGULAR_FONT_PATH}")
    print("源图映射：")
    print("\n".join(source_summary))
    # 自动重新生成星系身份卡，防止被 reset_output_directory 误删
    try:
        import sys
        sys.path.append(str(Path(__file__).parent))
        from generate_identity_cards import main as gen_identity
        gen_identity()
    except Exception as e:
        print(f"警告：自动重新生成身份卡失败：{e}")


if __name__ == "__main__":
    main()
