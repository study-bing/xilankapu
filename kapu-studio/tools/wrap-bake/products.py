"""四件产品的贴合套件烘焙入口：node 之外的活儿都在这里跑。"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from bake import *
from preview import render

A6 = "/Users/a1234/Desktop/展厅/西兰卡普/资料/UI设计需求及参考素材/附件6交互游戏素材"
PIN = "/Users/a1234/Desktop/展厅/西兰卡普/资料/UI设计需求及参考素材/拼接"
PAT = "/Users/a1234/Desktop/展厅/西兰卡普/资料/UI设计需求及参考素材/附件4拼接纹样素材"
OUT = "/Users/a1234/Desktop/展厅/西兰卡普/kapu-studio/public/assets/products/wrap"


def save_overlay(pid, name, rgba):
    d = os.path.join(OUT, pid)
    os.makedirs(d, exist_ok=True)
    Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8)).save(os.path.join(d, name))
    print('  overlay', name, rgba.shape)


def cutout_white(rgb, thr=238, soft=1.0):
    """把白底上的配件抠出来，返回 RGBA。"""
    mx = rgb.max(2); mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    m = (mn < thr) | (sat > 0.12)
    m = ndi.binary_closing(m, iterations=2)
    m = ndi.binary_fill_holes(m)
    lab, n = ndi.label(m)
    if n > 1:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = lab == (1 + int(np.argmax(sizes)))
    a = ndi.gaussian_filter(m.astype(np.float32), soft)
    out = np.dstack([rgb, a * 255])
    return out


def paste(base_shape, rgba, cx, cy, height, rot=0.0):
    """把配件按「中心 + 高度」贴到画布上，返回与底图等大的 RGBA。"""
    h, w = base_shape[:2]
    im = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8))
    scale = (height / 100 * h) / im.height
    im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS)
    if rot:
        im = im.rotate(rot, expand=True, resample=Image.BICUBIC)
    canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    canvas.paste(im, (int(cx / 100 * w - im.width / 2), int(cy / 100 * h - im.height / 2)), im)
    return np.asarray(canvas).astype(np.float32)


def bake_sheep():
    src = f"{A6}/小羊原件.jpeg"
    rgb = load(src)
    h, w = rgb.shape[:2]
    paint = np.load(os.path.join(HERE, 'mask-sheep-paint.npy'))
    body = np.load(os.path.join(HERE, 'mask-sheep-body.npy'))
    wool = np.load(os.path.join(HERE, 'mask-sheep-wool.npy'))
    # 主体轮廓：地面阴影不算器物（脚以下、既不在可缝区域也不是羊毛的部分）
    yy = np.mgrid[0:h, 0:w][0]
    subject = (body & (yy < 0.86 * h)) | paint | wool
    subject = ndi.binary_closing(subject, iterations=4)
    subject = ndi.binary_erosion(subject, iterations=2)
    bake('sheep', rgb, smooth_mask(paint, grow=0, feather=1.2), bulge=0.5, pattern_scale=1.0,
         extra={'label': '小羊'}, subject=subject)
    # 眼睛与嘴的绣线：布面盖上纹样后要原样留回来
    g = lum(rgb)
    eye = np.zeros((h, w), bool)
    x0, x1, y0, y1 = int(w * 0.86), int(w * 0.99), int(h * 0.28), int(h * 0.44)
    eye[y0:y1, x0:x1] = g[y0:y1, x0:x1] < 178
    eye = ndi.binary_dilation(eye, iterations=1)
    a = ndi.gaussian_filter(eye.astype(np.float32), 0.8)
    save_overlay('sheep', 'overlay.png', np.dstack([rgb, a * 255]))
    # 云纹铃铛围兜
    col = load(f"{A6}/小羊配件.jpeg")
    col = cutout_white(col)
    acc = paste(rgb.shape, col, 71.5, 55.5, 27.0)
    save_overlay('sheep', 'accessory.png', acc)


def bake_potato():
    src = f"{A6}/恩施小土豆成品图2.jpeg"
    rgb = load(src)
    h, w = rgb.shape[:2]
    subj = subject_mask(rgb, thr=238)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # 粉色织物（帽箍 + 围巾）：红高、蓝高于绿；土豆皮是橙黄色（蓝低于绿），不会被选中
    pink = (r > 170) & (b > g + 12) & (r > g + 25) & subj
    pink = ndi.binary_closing(pink, iterations=6)
    pink = ndi.binary_fill_holes(pink)
    # 细长的流苏不参与换纹样
    thin = ndi.binary_opening(pink, structure=np.ones((17, 17), bool))
    thin = ndi.binary_dilation(thin, iterations=6)
    paint = pink & thin
    paint = ndi.binary_opening(paint, iterations=3)
    lab, n = ndi.label(paint)
    sizes = ndi.sum(paint, lab, range(1, n + 1))
    keep = [i + 1 for i in range(n) if sizes[i] > 0.004 * h * w]
    paint = np.isin(lab, keep)
    print('potato paint%', round(paint.mean() * 100, 2), 'components', len(keep))
    mx = rgb.max(2)
    mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    subject = ((sat > 0.1) | (mx < 190)) & subj
    subject = ndi.binary_opening(subject, iterations=3)
    subject = ndi.binary_closing(subject, iterations=4)
    lab, n = ndi.label(subject)
    sizes = ndi.sum(subject, lab, range(1, n + 1))
    subject = lab == (1 + int(np.argmax(sizes)))
    subject = ndi.binary_erosion(subject, iterations=2)
    bake('potato', rgb, smooth_mask(paint, grow=0, feather=1.2), bulge=0.45, pattern_scale=1.3,
         extra={'label': '恩施小土豆'}, blank_color=(236, 214, 226), subject=subject)


def bake_hairpin():
    src = f"{PIN}/发簪.png"
    full = load(src)
    mask_full = np.load(os.path.join(HERE, 'mask-hairpin-full.npy'))
    crop = (14, 12, 54, 64)
    H, W = full.shape[:2]
    box = (int(W * crop[0] / 100), int(H * crop[1] / 100), int(W * crop[2] / 100), int(H * crop[3] / 100))
    base = np.asarray(Image.fromarray(full.astype(np.uint8)).crop(box).resize((1048, 806), Image.LANCZOS)).astype(np.float32)
    m = np.asarray(Image.fromarray((mask_full * 255).astype(np.uint8)).crop(box).resize((1048, 806), Image.LANCZOS)).astype(np.float32) / 255
    subject = subject_on_white(base, value_max=214) | (m > 0.5)
    subject = ndi.binary_closing(subject, structure=np.ones((19, 19), bool))
    subject = ndi.binary_fill_holes(subject)
    subject = ndi.binary_erosion(subject, iterations=2)
    bake('hairpin', base, smooth_mask(m > 0.5, grow=0, feather=1.0), bulge=0.4, pattern_scale=2.4,
         extra={'label': '发簪'}, subject=subject)


def bake_necklace():
    src = f"{PIN}/项链.png"
    rgb = load(src)
    h, w = rgb.shape[:2]
    subj = subject_mask(rgb, thr=240)
    rgb2 = rgb.copy(); rgb2[~subj] = 0
    m = grow_region(rgb2, (51.5, 78), grad_stop=9, color_tol=40, limit=subj)
    m = ndi.binary_closing(m, iterations=3); m = ndi.binary_fill_holes(m); m = ndi.binary_opening(m, iterations=2)
    lab, n = ndi.label(m); sizes = ndi.sum(m, lab, range(1, n + 1)); m = lab == (1 + int(np.argmax(sizes)))
    m = convex_hull_mask(m) & subj
    bake('necklace', rgb, smooth_mask(m, grow=1, feather=1.0), bulge=0.35, pattern_scale=2.0,
         extra={'label': '项链'}, subject=subject_on_white(rgb, value_max=214, max_hole=0.0003))


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if which in ('all', 'necklace'): bake_necklace()
    if which in ('all', 'hairpin'): bake_hairpin()
    if which in ('all', 'sheep'): bake_sheep()
    if which in ('all', 'potato'): bake_potato()


def bake_cropped(pid, src_name, crop, polygon, out_w, bulge=0.35, pattern_scale=1.0, label=''):
    """手绘多边形定可缝区域（白底白布的物件自动分割不出来），按 crop 裁出来再放大。"""
    full = load(f"{A6}/{src_name}")
    H, W = full.shape[:2]
    im = Image.new('L', (W, H), 0)
    ImageDraw.Draw(im).polygon([(int(x / 100 * W), int(y / 100 * H)) for x, y in polygon], fill=255)
    mask_full = np.asarray(im) > 127
    box = (int(W * crop[0] / 100), int(H * crop[1] / 100), int(W * crop[2] / 100), int(H * crop[3] / 100))
    bw, bh = box[2] - box[0], box[3] - box[1]
    out_h = int(round(out_w * bh / bw))
    base = np.asarray(Image.fromarray(full.astype(np.uint8)).crop(box).resize((out_w, out_h), Image.LANCZOS)).astype(np.float32)
    m = np.asarray(Image.fromarray((mask_full * 255).astype(np.uint8)).crop(box).resize((out_w, out_h), Image.LANCZOS)).astype(np.float32) / 255
    m = ndi.binary_closing(m > 0.5, iterations=3)
    m = ndi.binary_fill_holes(m)
    bake(pid, base, smooth_mask(m, grow=0, feather=1.2), bulge=bulge, pattern_scale=pattern_scale,
         extra={'label': label}, subject=ndi.binary_dilation(m, iterations=10))


def bake_bags():
    # 单肩包：牛仔布身（顶边布带与提手不换纹样）
    full = load(f"{A6}/单肩包原件.jpeg")
    H, W = full.shape[:2]
    r, g, b = full[..., 0], full[..., 1], full[..., 2]
    denim = (b > r + 14) & (b > 95) & (b > g + 4)
    denim = ndi.binary_closing(denim, iterations=4)
    denim = ndi.binary_fill_holes(denim)
    yy, xx = np.mgrid[0:H, 0:W]
    band = (yy > 0.478 * H) & (yy < 0.936 * H)
    m = denim & band
    m = ndi.binary_opening(m, iterations=5)
    lab, n = ndi.label(m)
    sizes = ndi.sum(m, lab, range(1, n + 1))
    m = lab == (1 + int(np.argmax(sizes)))
    subject = ndi.binary_opening(denim, iterations=3)
    lab, n = ndi.label(subject)
    sizes = ndi.sum(subject, lab, range(1, n + 1))
    subject = lab == (1 + int(np.argmax(sizes)))
    subject = ndi.binary_closing(subject, iterations=4)
    subject = ndi.binary_erosion(subject, iterations=2)
    bake('tote', full, smooth_mask(m, grow=0, feather=1.2), bulge=0.3, pattern_scale=1.0,
         extra={'label': '单肩包'}, subject=subject)
    bake_cropped('sachet', '香囊原件.jpeg', (30, 32, 68, 62),
                 [(49.5, 37.5), (63.2, 46.6), (49.5, 56.2), (35.6, 46.6)], 1048, bulge=0.5,
                 pattern_scale=0.9, label='香囊')
    bake_cropped('phone', '手机包原件.jpg', (26, 34, 84, 84),
                 [(32.5, 45.6), (55.8, 40.6), (77.6, 65.4), (56.6, 76.8)], 960, bulge=0.45,
                 pattern_scale=0.9, label='手机包')
