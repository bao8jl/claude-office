# Chụp tools/icon.html rồi gói thành biểu tượng app. Cần dev server: python tools/icon.py http://localhost:5199
# Cỡ 16-32 dùng bản cắt sát, vì thu nhỏ bản lớn thì mặt người chỉ còn vài điểm ảnh.
import subprocess, sys, tempfile, os
from PIL import Image
tmp = tempfile.mkdtemp()
def shot(query):
    f = os.path.join(tmp, "a.png")
    subprocess.run(["node", "tools/shot.mjs", f"{sys.argv[1]}/tools/icon.html{query}", f, "3000", "1024", "1024", "document.documentElement.style.background = 'none'"], check=True)
    return Image.open(f).convert("RGBA")
big, small = shot(""), shot("?nho=1")
at = lambda s: (small if s <= 32 else big).resize((s, s), Image.LANCZOS)
big.resize((512, 512), Image.LANCZOS).save("src-tauri/icons/icon.png", optimize=True)
small.resize((48, 48), Image.LANCZOS).save("src-tauri/icons/nho.png", optimize=True)
sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
at(256).save("src-tauri/icons/icon.ico", sizes=[(s, s) for s in sizes], append_images=[at(s) for s in sizes])
