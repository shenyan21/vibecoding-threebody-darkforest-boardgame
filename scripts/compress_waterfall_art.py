import os
import glob
from PIL import Image

def compress_images():
    src_dir = r"E:\codex_project\threebody\卡牌美术"
    dst_dir = r"E:\codex_project\threebody\public\waterfall"
    
    if not os.path.exists(dst_dir):
        os.makedirs(dst_dir)
        print(f"Created directory: {dst_dir}")
        
    # 获取所有的png文件
    png_files = glob.glob(os.path.join(src_dir, "*.png"))
    
    # 按照修改时间排序
    png_files.sort(key=lambda x: os.path.getmtime(x))
    
    print(f"Found {len(png_files)} PNG files in total.")
    
    # 区分前19张和后面的
    cards = []
    identities = []
    
    for i, file_path in enumerate(png_files):
        if i < 19:
            cards.append(file_path)
        else:
            identities.append(file_path)
            
    print(f"Cards count: {len(cards)}")
    print(f"Identities count: {len(identities)}")
    
    def process_list(file_paths, prefix):
        for idx, file_path in enumerate(file_paths):
            try:
                with Image.open(file_path) as img:
                    # 计算缩放后的高度，保持比例，宽度设为 300px
                    target_width = 300
                    w_percent = (target_width / float(img.size[0]))
                    target_height = int((float(img.size[1]) * float(w_percent)))
                    
                    # 缩放图片
                    img_resized = img.resize((target_width, target_height), Image.Resampling.LANCZOS)
                    
                    # 确定输出文件名
                    out_filename = f"{prefix}_{idx + 1}.webp"
                    out_path = os.path.join(dst_dir, out_filename)
                    
                    # 保存为 WebP
                    img_resized.save(out_path, "WEBP", quality=75)
                    print(f"Compressed: {os.path.basename(file_path)} -> {out_filename} ({target_width}x{target_height})")
            except Exception as e:
                print(f"Error processing {file_path}: {e}")

    print("\nProcessing Cards...")
    process_list(cards, "card")
    
    print("\nProcessing Identities...")
    process_list(identities, "identity")
    
    print("\nDone!")

if __name__ == "__main__":
    compress_images()
