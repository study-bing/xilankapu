"""烘焙「贴合套件」：可缝区域遮罩 + 弧长 UV 展开场 + 明暗层 + 深度 + 配件叠层。"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve

OUT = "/Users/a1234/Desktop/展厅/西兰卡普/kapu-studio/public/assets/products/wrap"
SRC = "/Users/a1234/Desktop/展厅/西兰卡普/资料/UI设计需求及参考素材"


def load(path, max_side=1400, crop=None, upscale=1.0):
    """crop=(x0%,y0%,x1%,y1%)：只取器物上真正要缝的那一块，放大到画布够用的尺寸。"""
    im = Image.open(path).convert('RGB')
    if crop:
        w, h = im.size
        im = im.crop((int(w * crop[0] / 100), int(h * crop[1] / 100), int(w * crop[2] / 100), int(h * crop[3] / 100)))
    s = upscale
    if max(im.size) * s > max_side:
        s = max_side / max(im.size)
    if abs(s - 1.0) > 1e-3:
        im = im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def lum(rgb):
    return rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


def background_mask(rgb, thr=240):
    """从四边出发，把近白且连通的区域当背景。"""
    mn = rgb.min(2)
    cand = mn > thr
    lab, n = ndi.label(cand)
    border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bg = np.isin(lab, [b for b in border if b > 0])
    return bg


def subject_mask(rgb, thr=240, open_iter=2, keep_largest=True):
    bg = background_mask(rgb, thr)
    subj = ~bg
    if open_iter:
        subj = ndi.binary_opening(subj, iterations=open_iter)
    if keep_largest:
        lab, n = ndi.label(subj)
        if n > 1:
            sizes = ndi.sum(subj, lab, range(1, n + 1))
            subj = lab == (1 + int(np.argmax(sizes)))
    return ndi.binary_fill_holes(subj)


def grow_region(rgb, seed_pct, grad_stop=14.0, color_tol=60.0, limit=None):
    """从种子点出发的区域生长：遇到强边缘或颜色突变就停。"""
    h, w = rgb.shape[:2]
    g = lum(rgb)
    gx = ndi.sobel(g, axis=1) / 8.0
    gy = ndi.sobel(g, axis=0) / 8.0
    grad = np.hypot(gx, gy)
    sx, sy = int(seed_pct[0] / 100 * w), int(seed_pct[1] / 100 * h)
    ref = rgb[max(0, sy - 3):sy + 4, max(0, sx - 3):sx + 4].reshape(-1, 3).mean(0)
    mask = np.zeros((h, w), bool)
    mask[sy, sx] = True
    from collections import deque
    q = deque([(sy, sx)])
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if ny < 0 or nx < 0 or ny >= h or nx >= w or mask[ny, nx]:
                continue
            if limit is not None and not limit[ny, nx]:
                continue
            if grad[ny, nx] > grad_stop:
                continue
            if np.abs(rgb[ny, nx] - ref).max() > color_tol:
                continue
            mask[ny, nx] = True
            ref = ref * 0.995 + rgb[ny, nx] * 0.005
            q.append((ny, nx))
    return mask


def inflate(mask, grid=320, smooth=1.2):
    """泊松膨胀：边界为 0、内部鼓起来，得到一张平滑的「鼓包」深度。"""
    h, w = mask.shape
    s = min(1.0, grid / max(h, w))
    gh, gw = max(8, int(h * s)), max(8, int(w * s))
    m = ndi.zoom(mask.astype(np.float32), (gh / h, gw / w), order=1) > 0.5
    idx = -np.ones((gh, gw), int)
    ys, xs = np.nonzero(m)
    idx[ys, xs] = np.arange(len(ys))
    n = len(ys)
    A = lil_matrix((n, n), dtype=np.float64)
    b = np.zeros(n)
    for k, (y, x) in enumerate(zip(ys, xs)):
        cnt = 0
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < gh and 0 <= nx < gw and idx[ny, nx] >= 0:
                A[k, idx[ny, nx]] = -1.0
                cnt += 1
        A[k, k] = cnt
        b[k] = 1.0
    z = spsolve(A.tocsc(), b)
    zz = np.zeros((gh, gw), np.float32)
    zz[ys, xs] = z
    zz = ndi.gaussian_filter(zz, smooth)
    zz = ndi.zoom(zz, (h / gh, w / gw), order=1)
    zz *= mask
    mx = zz.max()
    return zz / mx if mx > 0 else zz


def arclen_uv(z, mask, depth_px):
    """把鼓包表面按弧长展开：表面越陡，屏幕上一像素对应的布越长。
    depth_px 是鼓包的实际高度（像素），z 已归一化到 0..1。"""
    h, w = z.shape
    # 深度先做大半径平滑：边界上的陡坡被摊开后，相邻两行的累计弧长才不会互相错开（否则布面会出现接缝）
    zs = ndi.gaussian_filter(z, 18.0)
    gx = np.clip(np.gradient(zs, axis=1) * depth_px, -2.2, 2.2)
    gy = np.clip(np.gradient(zs, axis=0) * depth_px, -2.2, 2.2)
    du = np.sqrt(1.0 + gx ** 2)
    dv = np.sqrt(1.0 + gy ** 2)
    U = np.cumsum(du, axis=1)
    V = np.cumsum(dv, axis=0)
    # 锚定：让可缝区域的形心和它自己的屏幕位置对齐，布面中心不会跑偏
    ys, xs = np.nonzero(mask)
    if len(ys):
        U -= U[ys, xs].mean() - xs.mean()
        V -= V[ys, xs].mean() - ys.mean()
    return U.astype(np.float32), V.astype(np.float32)


def encode16(arr, vmin, vmax):
    t = np.clip((arr - vmin) / (vmax - vmin), 0, 1) * 65535.0
    hi = np.floor(t / 256).astype(np.int32)
    lo = np.floor(t - hi * 256).astype(np.int32)
    return np.stack([hi, lo, np.full_like(hi, 255)], -1).astype(np.uint8)


def bake(pid, base_path, paint, bulge=0.55, pattern_scale=1.0, extra=None, blank_color=None, subject=None):
    rgb = base_path if isinstance(base_path, np.ndarray) else load(base_path)
    h, w = rgb.shape[:2]
    paint = paint.astype(np.float32)
    inside = paint > 0.5
    if blank_color is not None:
        # 底图可缝区域里已经有旧纹样：先换成素色布，否则它的明暗会被乘进新纹样里
        rgb = neutral_blank(rgb, paint, color=blank_color)
    z = inflate(inside)
    dmax = float(ndi.distance_transform_edt(inside).max())
    depth_px = bulge * dmax
    U, V = arclen_uv(z, inside, depth_px)
    # 明暗：底图自身的亮度（白坯的亮度就是它的光影），再加一点鼓包法线的立体感
    g = lum(rgb)
    ref = np.median(g[inside]) if inside.any() else 200.0
    shade = np.clip(g / max(ref, 1.0), 0.5, 1.18)
    gx = np.gradient(ndi.gaussian_filter(z, 2.0), axis=1) * depth_px
    gy = np.gradient(ndi.gaussian_filter(z, 2.0), axis=0) * depth_px
    nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1.0)
    light = (-0.35 * gx - 0.5 * gy + 0.8 * nz) / np.sqrt(0.35**2 + 0.5**2 + 0.8**2)
    shade = shade * (0.86 + 0.14 * np.clip(light / 0.8, 0, 1.2))
    shade = np.clip(shade, 0.35, 1.2)

    # 主体轮廓：3D 浮雕预览用它裁出器物本身
    if subject is None:
        subject = ~background_mask(rgb, thr=250)
        subject = ndi.binary_opening(subject, iterations=3)
        lab, n = ndi.label(subject)
        if n > 1:
            sizes = ndi.sum(subject, lab, range(1, n + 1))
            subject = lab == (1 + int(np.argmax(sizes)))
        if subject.mean() < 0.06:
            subject = ndi.binary_dilation(inside, iterations=6)
        # 不填洞：镂空处（羊角环、提手、挂绳圈）本来就能看到背景；
        # 再向内收两像素，白底照片的抗锯齿边才不会在暗场里留一圈白边
        subject = ndi.binary_erosion(subject, iterations=2)
    Image.fromarray((subject * 255).astype(np.uint8)).save(os.path.join(OUT, pid, 'alpha.png')) if False else None

    d = os.path.join(OUT, pid)
    os.makedirs(d, exist_ok=True)
    Image.fromarray((subject * 255).astype(np.uint8)).save(os.path.join(d, 'alpha.png'))
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(d, 'base.jpg'), quality=92)
    Image.fromarray((np.clip(paint, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'paint.png'))
    Image.fromarray((np.clip(shade / 1.25, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'shade.png'))
    Image.fromarray((np.clip(z, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'depth.png'))
    # UV 场：粗网格 + 16 位拆分，运行时双线性放大
    gs = 256
    su = np.linspace(0, w - 1, gs)
    sv = np.linspace(0, h - 1, gs)
    Uc = ndi.map_coordinates(U, np.meshgrid(sv, su, indexing='ij'), order=1)
    Vc = ndi.map_coordinates(V, np.meshgrid(sv, su, indexing='ij'), order=1)
    umin, umax = float(U.min()), float(U.max())
    vmin, vmax = float(V.min()), float(V.max())
    lo = min(umin, vmin)
    hi = max(umax, vmax)
    Image.fromarray(encode16(Uc, lo, hi)).save(os.path.join(d, 'uv-u.png'))
    Image.fromarray(encode16(Vc, lo, hi)).save(os.path.join(d, 'uv-v.png'))
    meta = {
        'id': pid, 'width': w, 'height': h,
        'uvMin': lo, 'uvMax': hi,
        'patternScale': pattern_scale,
        'depthPx': round(depth_px, 2),
    }
    if extra:
        meta.update(extra)
    with open(os.path.join(d, 'meta.json'), 'w') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    print(pid, 'w/h', w, h, 'paint%', round(float(inside.mean() * 100), 2), 'uv range', round(lo, 1), round(hi, 1))
    return rgb, paint, U, V, shade, z


def convex_hull_mask(mask):
    """可缝区域是凸的（镶口、盾形），用凸包把缺的地方补齐。"""
    from scipy.spatial import ConvexHull
    from PIL import ImageDraw
    ys, xs = np.nonzero(mask)
    if len(ys) < 3:
        return mask
    pts = np.stack([xs, ys], 1).astype(np.float64)
    hull = ConvexHull(pts)
    poly = [(int(pts[i][0]), int(pts[i][1])) for i in hull.vertices]
    im = Image.new('L', (mask.shape[1], mask.shape[0]), 0)
    ImageDraw.Draw(im).polygon(poly, fill=255)
    return np.asarray(im) > 127


def smooth_mask(mask, grow=0, feather=1.2):
    """遮罩收边：先膨胀/收缩，再羽化成软边。"""
    m = mask.astype(np.float32)
    if grow > 0:
        m = ndi.grey_dilation(m, size=(2 * grow + 1, 2 * grow + 1))
    elif grow < 0:
        m = ndi.grey_erosion(m, size=(2 * -grow + 1, 2 * -grow + 1))
    return np.clip(ndi.gaussian_filter(m, feather), 0, 1)


def neutral_blank(rgb, paint, color=(226, 219, 203), strength=1.0):
    """把可缝区域换成一块素色布（保留底图的大致明暗），得到「素坯」状态。"""
    g = lum(rgb)
    inside = paint > 0.5
    ref = np.median(g[inside]) if inside.any() else 200.0
    rel = np.clip(g / max(ref, 1.0), 0.55, 1.12)
    rel = ndi.gaussian_filter(rel, 6)
    blank = rgb.copy()
    tone = np.array(color, dtype=np.float32)[None, None, :] * rel[..., None]
    a = np.clip(paint, 0, 1)[..., None] * strength
    blank = blank * (1 - a) + tone * a
    return blank


def subject_on_white(rgb, value_max=218, sat_min=0.08, max_hole=0.004):
    """白底产品照的主体：比白底暗、或带颜色的像素；小孔补上，大镂空（羊角环、提手圈）留空。"""
    mx = rgb.max(2)
    mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    m = (mx < value_max) | (sat > sat_min)
    m = ndi.binary_opening(m, iterations=2)
    lab, n = ndi.label(m)
    if n > 1:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = lab == (1 + int(np.argmax(sizes)))
    holes = ndi.binary_fill_holes(m) & ~m
    lab, n = ndi.label(holes)
    if n:
        sizes = ndi.sum(holes, lab, range(1, n + 1))
        h, w = m.shape
        m = m | np.isin(lab, [i + 1 for i in range(n) if sizes[i] < max_hole * h * w])
    return ndi.binary_erosion(m, iterations=2)


def register_by_bbox(src_mask, dst_mask):
    """两张同一件器物的图（一张素坯一张成图）按主体外接框对齐，返回 把 src 坐标换到 dst 坐标的相似变换。"""
    def box(m):
        ys, xs = np.nonzero(m)
        return xs.min(), ys.min(), xs.max(), ys.max()
    sx0, sy0, sx1, sy1 = box(src_mask)
    dx0, dy0, dx1, dy1 = box(dst_mask)
    kx = (dx1 - dx0) / max(1, (sx1 - sx0))
    ky = (dy1 - dy0) / max(1, (sy1 - sy0))
    k = (kx + ky) / 2
    return {'k': k, 'tx': dx0 - k * sx0, 'ty': dy0 - k * sy0}


def warp_mask(mask, tf, shape):
    """把 src 的遮罩按相似变换搬到 dst 的画布上。"""
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w]
    sx = ((xx - tf['tx']) / tf['k']).astype(np.float32)
    sy = ((yy - tf['ty']) / tf['k']).astype(np.float32)
    return ndi.map_coordinates(mask.astype(np.float32), [sy, sx], order=1, mode='constant', cval=0) > 0.5


def color_mask(rgb, sat_thr=0.22, subj=None, close=4, open_iter=3, largest=True):
    """成图里「已经绣上纹样」的区域：饱和度明显高于金属/白坯。"""
    mx = rgb.max(2)
    mn = rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    m = sat > sat_thr
    if subj is not None:
        m &= subj
    m = ndi.binary_closing(m, iterations=close)
    m = ndi.binary_fill_holes(m)
    m = ndi.binary_opening(m, iterations=open_iter)
    if largest:
        lab, n = ndi.label(m)
        if n > 1:
            sizes = ndi.sum(m, lab, range(1, n + 1))
            m = lab == (1 + int(np.argmax(sizes)))
    return m


def refine_registration(src_mask, dst_mask, tf, span=(0.02, 8), steps=(9, 9, 9)):
    """在外接框配准的基础上做一次局部搜索，把 IoU 调到最高。"""
    best = dict(tf)
    best_iou = -1
    for it in range(3):
        for dk in np.linspace(-span[0], span[0], steps[0]):
            for dtx in np.linspace(-span[1], span[1], steps[1]):
                for dty in np.linspace(-span[1], span[1], steps[2]):
                    t = {'k': best['k'] * (1 + dk), 'tx': best['tx'] + dtx, 'ty': best['ty'] + dty}
                    w = warp_mask(src_mask, t, dst_mask.shape)
                    iou = (w & dst_mask).sum() / max(1, (w | dst_mask).sum())
                    if iou > best_iou:
                        best_iou = iou
                        best = t
        span = (span[0] / 3, span[1] / 3)
    return best, float(best_iou)
