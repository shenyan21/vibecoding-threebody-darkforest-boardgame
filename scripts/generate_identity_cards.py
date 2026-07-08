#!/usr/bin/env python3
import sys
from pathlib import Path
from PIL import Image, ImageDraw

def main():
    root = Path(__file__).resolve().parents[1]
    art_dir = root / "卡牌美术"
    output_dir = root / "output_cards"
    
    # 查找符合命名的图片
    images = sorted([
        p for p in art_dir.iterdir()
        if p.is_file() and p.name.startswith("ChatGPT Image 2026年7月6日") and p.suffix.lower() in {".png", ".jpg", ".jpeg"}
    ])
    images = images[-10:]
    
    if len(images) != 10:
        print(f"Error: Expected exactly 10 identity images, found {len(images)}", file=sys.stderr)
        for i, img in enumerate(images):
            print(f"  {i}: {img.name}")
        sys.exit(1)
        
    print("Found 10 identity images:")
    for i, img in enumerate(images):
        print(f"  {i} (back if 0 else star {i}): {img.name}")
        
    # 创建圆形掩模 (256x256)
    size = 256
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size, size), fill=255)
    
    # 输出映射
    names = ["identity_back.png"] + [f"identity_{i}.png" for i in range(1, 10)]
    
    for idx, path in enumerate(images):
        with Image.open(path) as img:
            w, h = img.size
            min_side = min(w, h)
            # 中央裁剪
            left = (w - min_side) // 2
            top = (h - min_side) // 2
            right = left + min_side
            bottom = top + min_side
            cropped = img.crop((left, top, right, bottom))
            
            # 缩放至 256x256
            resized = cropped.resize((size, size), Image.Resampling.LANCZOS)
            rgba = resized.convert("RGBA")
            rgba.putalpha(mask)
            
            out_path = output_dir / names[idx]
            rgba.save(out_path, format="PNG")
            print(f"Saved: {out_path.name}")
            
    print("All identity cards processed successfully!")

if __name__ == "__main__":
    main()
