"""只重算发簪/项链的主体轮廓（alpha.png），不动套件里其它图。

什么时候用：改了主体轮廓的判定（比如镂空要不要留空），只想快速看效果。
整套重烘用 `python products.py hairpin` / `python products.py necklace`。
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from bake import load, subject_on_white
from products import OUT, PIN


def save(pid, m):
    Image.fromarray((m * 255).astype(np.uint8)).save(os.path.join(OUT, pid, 'alpha.png'))
    print(pid, m.shape, 'cover%', round(m.mean() * 100, 2))


def hairpin_base():
    full = load(f"{PIN}/发簪.png")
    crop = (14, 12, 54, 64)
    H, W = full.shape[:2]
    box = (int(W * crop[0] / 100), int(H * crop[1] / 100), int(W * crop[2] / 100), int(H * crop[3] / 100))
    base = np.asarray(Image.fromarray(full.astype(np.uint8)).crop(box).resize((1048, 806), Image.LANCZOS)).astype(np.float32)
    mask_full = np.load(os.path.join(HERE, 'mask-hairpin-full.npy'))
    m = np.asarray(Image.fromarray((mask_full * 255).astype(np.uint8)).crop(box).resize((1048, 806), Image.LANCZOS)).astype(np.float32) / 255
    return base, m


# 项链：羊角环、铃铛缝是镂空，max_hole 调小，别把它们当小孔补上
save('necklace', subject_on_white(load(f"{PIN}/项链.png"), value_max=214, max_hole=0.0003))

# 发簪：镶口比白底还亮，单靠亮度判不出主体；可缝区域必须并进来，
# 镶口与簪身之间那条亮边用一次大闭运算 + 补洞收掉
base, m = hairpin_base()
subj = subject_on_white(base, value_max=214) | (m > 0.5)
subj = ndi.binary_closing(subj, structure=np.ones((19, 19), bool))
subj = ndi.binary_fill_holes(subj)
subj = ndi.binary_erosion(subj, iterations=2)
save('hairpin', subj)

# 复核：把主体轮廓贴到深色底上，肉眼看有没有漏掉器物或带进白底
tiles = []
for pid in ('necklace', 'hairpin'):
    a = Image.open(f'{OUT}/{pid}/alpha.png').convert('L')
    b = Image.open(f'{OUT}/{pid}/base.jpg').convert('RGB')
    bg = Image.new('RGB', b.size, (18, 14, 12))
    tiles.append(Image.composite(b, bg, a).resize((520, int(520 * b.height / b.width))))
h = max(t.height for t in tiles)
sheet = Image.new('RGB', (1040, h), (18, 14, 12))
sheet.paste(tiles[0], (0, 0))
sheet.paste(tiles[1], (520, 0))
sheet.save(os.path.join(HERE, 'alpha-fix.jpg'), quality=92)
