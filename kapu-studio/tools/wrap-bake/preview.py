"""离线预览：按运行时的做法把一张纹样贴到器物上（UV 展开 + 明暗 + 遮罩）。"""
import os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

OUT = "/Users/a1234/Desktop/展厅/西兰卡普/kapu-studio/public/assets/products/wrap"


def load_kit(pid):
    d = os.path.join(OUT, pid)
    base = np.asarray(Image.open(os.path.join(d, 'base.jpg')).convert('RGB')).astype(np.float32)
    paint = np.asarray(Image.open(os.path.join(d, 'paint.png')).convert('L')).astype(np.float32) / 255
    shade = np.asarray(Image.open(os.path.join(d, 'shade.png')).convert('L')).astype(np.float32) / 255 * 1.25
    depth = np.asarray(Image.open(os.path.join(d, 'depth.png')).convert('L')).astype(np.float32) / 255
    meta = json.load(open(os.path.join(d, 'meta.json')))
    h, w = paint.shape
    gs = 256
    def dec(name):
        a = np.asarray(Image.open(os.path.join(d, name)).convert('RGB')).astype(np.float32)
        v = a[..., 0] * 256 + a[..., 1]
        v = v / 65535 * (meta['uvMax'] - meta['uvMin']) + meta['uvMin']
        return ndi.zoom(v, (h / gs, w / gs), order=1)
    U = dec('uv-u.png'); V = dec('uv-v.png')
    return base, paint, shade, depth, U, V, meta


def render(pid, tex_path, scale=1.0, offset=(0, 0), out=None, crop=None):
    base, paint, shade, depth, U, V, meta = load_kit(pid)
    h, w = paint.shape
    tex = Image.open(tex_path).convert('RGB')
    tex = np.asarray(tex).astype(np.float32)
    th, tw = tex.shape[:2]
    uu = (U * scale + offset[0]) % tw
    vv = (V * scale + offset[1]) % th
    col = tex[vv.astype(int) % th, uu.astype(int) % tw]
    col = col * shade[..., None]
    a = np.clip(paint, 0, 1)[..., None]
    res = base * (1 - a) + np.clip(col, 0, 255) * a
    im = Image.fromarray(np.clip(res, 0, 255).astype(np.uint8))
    if out:
        im.save(out, quality=92)
        print('saved', out, im.size)
    return im


def render_full(pid, tex_path, scale=1.0, offset=(0, 0), out=None, overlays=('overlay.png', 'accessory.png')):
    """带上叠层（眼睛绣线、配件）一起出图，用来和成图对照。"""
    base, paint, shade, depth, U, V, meta = load_kit(pid)
    h, w = paint.shape
    tex = np.asarray(Image.open(tex_path).convert('RGB')).astype(np.float32)
    th, tw = tex.shape[:2]
    uu = (U * scale + offset[0]) % tw
    vv = (V * scale + offset[1]) % th
    col = tex[vv.astype(int) % th, uu.astype(int) % tw] * shade[..., None]
    a = np.clip(paint, 0, 1)[..., None]
    res = base * (1 - a) + np.clip(col, 0, 255) * a
    d = os.path.join(OUT, pid)
    for name in overlays:
        p = os.path.join(d, name)
        if not os.path.exists(p):
            continue
        ov = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)
        oa = ov[..., 3:4] / 255
        res = res * (1 - oa) + ov[..., :3] * oa
    im = Image.fromarray(np.clip(res, 0, 255).astype(np.uint8))
    if out:
        im.save(out, quality=92)
        print('saved', out, im.size)
    return im
