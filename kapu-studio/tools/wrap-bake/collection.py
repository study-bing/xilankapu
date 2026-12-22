import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from scipy.interpolate import CubicSpline

from bake import encode16

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT.parent / '资料' / '拼接'
OUT = ROOT / 'public/assets/products/wrap'


def photo(number, width):
    image = Image.open(SOURCE / f'图片{number}.png').convert('RGB')
    return image.resize((width * 2, round(width * 2 * image.height / image.width)), Image.Resampling.LANCZOS)


def outline(image, points, smooth=True):
    mask = Image.new('L', image.size)
    vertices = np.array(points + points[:1]) * 2
    if smooth:
        times = np.cumsum(np.r_[0, np.linalg.norm(np.diff(vertices, axis=0), axis=1)])
        vertices = CubicSpline(times, vertices, bc_type='periodic')(np.arange(0, times[-1], .65))
    ImageDraw.Draw(mask).polygon([tuple(point) for point in vertices], fill=255)
    return np.asarray(mask) > 127


def main_shape(mask):
    labels, _ = ndimage.label(ndimage.binary_closing(mask, iterations=3))
    return labels == np.argmax(np.bincount(labels.ravel())[1:]) + 1


def grayscale(values):
    return Image.fromarray(np.clip(255 * values, 0, 255).astype('uint8'))


def seam_path(mask):
    reduced = np.asarray(mask.resize((240, 240))) > 128
    labels, count = ndimage.label(reduced)
    if not count:
        return []
    field = np.pad(labels == np.bincount(labels.ravel())[1:].argmax() + 1, 1)
    row, column = np.argwhere(field)[0]
    start = row, column
    directions = [(0,1),(1,1),(1,0),(1,-1),(0,-1),(-1,-1),(-1,0),(-1,1)]
    direction = 6
    path = []
    for step in range(field.size):
        if step % 5 == 0:
            path.append([round((column - .5) / 2.4, 2), round((row - .5) / 2.4, 2)])
        for offset in range(8):
            index = (direction + offset) % 8
            delta_row, delta_col = directions[index]
            if field[row + delta_row, column + delta_col]:
                row += delta_row
                column += delta_col
                direction = (index + 6 - index % 2) % 8
                break
        if (row, column) == start:
            break
    return path


def save_kit(name, image, alpha, paint, shade, depth, horizontal, vertical, box, **extras):
    folder = OUT / name
    folder.mkdir(exist_ok=True)
    bounds = tuple(value * 2 for value in box)
    base = image.crop(bounds)
    base.save(folder / 'base.jpg', quality=96, subsampling=0)
    if name in ('necklace', 'hairpin'):
        metal = alpha & ~paint
        if name == 'necklace':
            metal[:730] = False
        finish = np.stack([paint, .88 - metal * .54, metal * .69], axis=2)
        Image.fromarray((finish * 255).astype('uint8')).crop(bounds).filter(ImageFilter.GaussianBlur(2)).save(folder / 'finish.png')
    for title, channel in [('alpha', alpha), ('paint', paint), ('shade', shade / 1.25), ('depth', depth)]:
        grayscale(channel).crop(bounds).filter(ImageFilter.GaussianBlur(1.1)).save(folder / f'{title}.png')
    span = max(base.size)
    for title, coord, offset in [('uv-u', horizontal, box[0]), ('uv-v', vertical, box[1])]:
        plane = Image.fromarray(np.float32((coord - offset) * 2)).crop(bounds).resize((256, 256), Image.Resampling.BILINEAR)
        Image.fromarray(encode16(np.asarray(plane), -span / 2, span * 1.5)).save(folder / f'{title}.png')
    contour = grayscale(paint).crop(bounds)
    if name == 'potato':
        ImageDraw.Draw(contour).rectangle((0,0,contour.width,528), fill=0)
    meta = dict(id=name, width=base.width, height=base.height, uvMin=-span / 2, uvMax=span * 1.5, contour=seam_path(contour), **extras)
    (folder / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n')
    print(name, base.size)


def grid(image):
    return np.indices((image.height, image.width), dtype=np.float32) / 2


def volume(mask, radius):
    distance = ndimage.distance_transform_edt(mask) / (2 * radius)
    return np.sqrt(1 - np.maximum(0, 1 - distance) ** 2)


def sheep():
    image = photo(2, 500)
    rows, cols = grid(image)
    body = outline(image, [(47,370),(60,339),(86,316),(140,289),(260,220),(337,150),(427,163),(463,179),(483,206),(483,236),(462,260),(412,272),(397,292),(396,364),(394,416),(378,495),(370,547),(354,568),(322,571),(291,560),(274,521),(262,495),(235,485),(194,486),(172,510),(152,546),(127,556),(95,553),(69,523),(51,471),(43,423)])
    horn = outline(image, [(309,114),(272,95),(226,78),(183,85),(140,112),(110,154),(101,204),(111,261),(146,300),(194,309),(239,294),(266,265),(273,221),(264,183),(242,170),(226,182),(222,218),(215,239),(190,245),(177,232),(180,197),(194,176),(229,166),(257,174)])
    tail = outline(image, [(59,337),(27,322),(34,270),(58,239),(99,230),(133,292),(90,313)])
    wool = outline(image, [(264,209),(272,170),(307,116),(292,95),(319,69),(346,54),(383,65),(421,88),(437,123),(426,159),(389,155),(353,184),(314,221),(281,228)]) | tail
    alpha = body | horn | wool
    paint = alpha & ~wool
    distance = ndimage.distance_transform_edt(body)
    depth = np.maximum(volume(body, 130) * .86, volume(horn, 51) * .92)
    depth = np.maximum(depth, volume(wool, 52) * .65)
    shade = (np.asarray(image.convert('L')) / 242) ** 1.75
    shade *= .69 + .38 * np.minimum(1, np.sqrt(distance / 100) + horn * .67)
    shade *= 1 - .35 * np.exp(-ndimage.distance_transform_edt(~horn) / 14) * ~horn
    shade *= 1 - .2 * np.exp(-ndimage.distance_transform_edt(~wool) / 10)
    axis = (cols - 228) / 193
    horizontal = cols + 19 * axis ** 3
    vertical = rows - 19 * axis ** 2 + 9 * np.sin((rows - 310) / 84)
    horizontal[horn] = (193 + (cols - 193) * 1.28 + (rows - 186) * .34)[horn]
    vertical[horn] = (rows - (cols - 216) * .34)[horn]
    head = (cols > 314) & (rows < 296)
    vertical[head] += ((296 - rows[head]) * .18)
    save_kit('sheep', image, alpha, paint, shade, depth, horizontal, vertical, (0,0,500,621),
             overlay=True, accessory='ACC-012', thickness=.39, label='小羊')
    face = Image.new('RGBA', image.size)
    pen = ImageDraw.Draw(face)
    pen.ellipse((805,395,827,418), '#281913', '#ead4a1', 3)
    pen.ellipse((810,400,815,405), '#fff8e5')
    for points in [[(931,433),(943,444),(951,437)],[(943,444),(935,477),(923,484)],[(935,477),(944,485)]]:
        pen.line(points, '#35231e', 8)
        pen.line(points, '#f3ddae', 3)
    face.save(OUT / 'sheep/overlay.png')
    original = Image.open(ROOT / 'public/assets/products/云纹铃铛配件.png').convert('RGBA')
    original = original.crop(original.getbbox())
    original.thumbnail((205,224), Image.Resampling.LANCZOS)
    badge = Image.new('RGBA', image.size)
    badge.alpha_composite(original, (704 - original.width // 2, 595))
    shadow = Image.new('RGBA', image.size, (32,14,9))
    shadow.putalpha(badge.getchannel('A').filter(ImageFilter.GaussianBlur(10)).point(lambda value: value * .65))
    shadow.alpha_composite(badge)
    shadow.save(OUT / 'sheep/accessory.png')


def potato():
    image = photo(5, 720)
    rows, cols = grid(image)
    upper = 165 + .003 * (cols - 400) ** 2 + .000000056 * (cols - 400) ** 4
    lower = 289 + .041 * (cols - 265) - .00012 * (cols - 364) ** 2
    alpha = main_shape(np.asarray(image.convert('L')) < 211)
    alpha = ndimage.binary_erosion(ndimage.binary_fill_holes(alpha), iterations=3)
    band = (rows >= lower) & (rows < 356 + (cols - 264) * .053) & alpha
    cap = (rows < upper) & alpha
    alpha = ndimage.binary_opening(alpha, iterations=4)
    offset = (cols - 397) / 138
    shade = 1.08 - .36 * offset ** 2 - .12 * np.cos((rows - lower) * .08)
    shade += .07 * np.sin(rows * 3.3) * np.cos(cols * 3.3)
    shade[cap] = (1 - .45 * np.minimum(1, ((cols - 394) / np.maximum(28, (rows - 14) * .72)) ** 2))[cap]
    shade *= 1 - .39 * np.exp(-ndimage.distance_transform_edt(band | cap) / 7)
    horizontal = cols + 19 * offset ** 3
    vertical = rows + 8 * offset ** 2 - (cols - 400) * .04
    vertical[cap] = (rows + 33 * offset ** 2 + 104)[cap]
    neutral = np.array(image)
    neutral[band | cap] = np.clip(shade[band | cap,None] * [236,218,184], 0,255)
    box = (155,0,635,480)
    save_kit('potato', Image.fromarray(neutral), alpha, band | cap, shade, volume(alpha, 142), horizontal, vertical, box,
             thickness=.66, label='恩施小土豆')
    top = photo(4, 720).resize((1104,958))
    bare = Image.new('RGB', image.size, 'white')
    bare.paste(top, (179,0))
    clear = ndimage.binary_fill_holes(ndimage.binary_erosion(main_shape(np.asarray(bare.convert('L')) < 212), iterations=2))
    join = np.minimum(upper + 13, 236)
    clear = np.where(rows >= join, alpha, clear)
    clear = ndimage.gaussian_filter(clear.astype('float32'), 6) > .5
    felt = np.random.default_rng(42).normal(1, .06, alpha.shape)
    felt = ndimage.gaussian_filter(felt, .6) * (1.01 - .19 * offset ** 2)
    plain = Image.fromarray(np.uint8(np.clip(felt[...,None] * [222,172,90], 0,255)))
    bare.paste(plain, mask=grayscale((rows - 84) / 65))
    blend = np.maximum((rows - join + 7) / 26, (rows - 248) / 27)
    bare.paste(Image.fromarray(neutral), mask=grayscale(blend))
    bare.paste('white', mask=grayscale(~ndimage.binary_dilation(clear, iterations=2)))
    save_kit('potato-bare', bare, clear, band, shade, volume(clear, 142), horizontal, vertical, box,
             thickness=.66, label='恩施小土豆')
    image.crop(tuple(value * 2 for value in box)).save(OUT / 'potato/finished.jpg', quality=96)
    for name, face in [('potato', alpha & ~cap & (rows < lower)), ('potato-bare', clear & (rows < lower))]:
        reverse = plain.copy()
        reverse.putalpha(grayscale(face).filter(ImageFilter.GaussianBlur(1)))
        reverse.crop(tuple(value * 2 for value in box)).save(OUT / name / 'reverse.png')
    hat = image.copy()
    hat.putalpha(grayscale(cap))
    hat.crop(hat.getbbox()).save(OUT / 'potato/hat.png')


def jewelry():
    image = photo(6, 720)
    rows, cols = grid(image)
    plate = outline(image, [(187,169),(197,157),(205,145),(230,134),(236,145),(242,167),(261,188),(228,204),(207,224),(188,201)])
    shaft = outline(image, [(256,185),(432,224),(529,245),(630,272),(674,288),(670,290),(626,286),(531,263),(430,235),(258,196)], False)
    tassel = ((cols-137)**2 + (rows-263)**2 < 15**2) | ((rows > 164) & (rows < 253) & (abs(cols - (182 - (rows-164)*.47)) < 3.8))
    beads = ((cols-254)**2 + (rows-167)**2 < 7**2) | ((cols-244)**2 + (rows-205)**2 < 7**2)
    alpha = plate | shaft | tassel | beads
    paint = outline(image, [(191,170),(200,159),(207,147),(230,138),(234,151),(242,174),(255,187),(227,200),(207,218),(191,199)])
    shade = .68 + .35 * volume(paint, 14)
    save_kit('hairpin', image, alpha, paint, shade, volume(alpha, 24), cols + (rows-178)*.48, rows - (cols-221)*.48,
             (83,76,711,348), thickness=.06, label='发簪')
    image = photo(8, 615)
    rows, cols = grid(image)
    alpha = main_shape(np.asarray(image.convert('L')) < 218)
    paint = outline(image, [(232,527),(238,521),(389,526),(396,555),(387,589),(357,613),(309,623),(263,611),(234,582)])
    paint &= (rows > 520 + (cols-237)*.028)
    alpha |= paint
    depth = volume(alpha, 32)
    shade = .57 + .51 * volume(paint, 18) - (cols - 302) * .0007
    save_kit('necklace', image, alpha, paint, shade, depth, cols, rows - (cols-311)*.025 + .0009*(cols-311)**2,
             (100,0,520,714), thickness=.105, label='项链')


def bags():
    assets = ROOT / 'public/assets/game'
    phone = Image.open(assets / '手机包原件.jpg').convert('RGB').resize((990,1320))
    rows, cols = grid(phone)
    body = outline(phone, [(124,319),(160,296),(220,267),(255,256),(277,280),(414,443),(416,454),(282,535),(273,531),(133,336)], False)
    strap = outline(phone, [(121,349),(90,268),(102,217),(140,194),(199,204),(251,240),(273,268),(290,271),(266,275),(253,259),(240,245),(174,205),(120,211),(99,256),(122,325),(141,346),(125,355)])
    alpha = body | (strap & (np.asarray(phone.convert('L')) < 247))
    paint = body & (rows > 332 - .44 * (cols - 158))
    shade = (np.asarray(phone.convert('L')) / 238) ** 1.8 * (.74 + .29 * volume(body, 30))
    save_kit('phone', phone, alpha, paint, shade, volume(body, 62), cols - .56*(rows-386), rows + .56*(cols-278),
             (55,157,445,565), label='手机包')

    sachet = Image.open(assets / '香囊原件.jpeg').convert('RGB').resize((1240,1240))
    rows, cols = grid(sachet)
    paint = outline(sachet, [(297,209),(309,215),(349,255),(382,279),(367,294),(332,331),(314,359),(296,332),(251,299),(231,288),(249,272),(281,235)])
    ribbon = outline(sachet, [(298,213),(287,154),(288,104),(280,45),(288,24),(310,17),(329,32),(319,76),(298,132),(302,211),(291,154),(298,112),(319,46),(303,25),(286,46),(297,108),(294,159),(305,211)], False)
    tassel = outline(sachet, [(313,355),(322,401),(328,447),(357,600),(298,605),(249,589),(283,512),(305,427),(309,377)], False)
    alpha = paint | ribbon | tassel
    depth = volume(paint, 59)
    save_kit('sachet', sachet, alpha, paint, .64 + .5 * depth, depth, cols + (cols-307)**3/28000, rows + (rows-282)**3/24000,
             (125,0,495,620), label='香囊')

    tote = Image.open(assets / '单肩包原件.jpeg').convert('RGB').resize((1028,1320))
    rows, cols = grid(tote)
    body = outline(tote, [(96,259),(194,265),(322,266),(420,259),(427,445),(433,597),(426,637),(405,643),(99,645),(88,628),(80,565),(88,340)], False)
    strap = outline(tote, [(173,265),(202,104),(211,76),(235,48),(256,38),(279,35),(309,43),(329,67),(340,102),(335,199),(340,265),(313,266),(303,118),(296,82),(285,60),(269,49),(249,51),(233,72),(211,128),(197,266)], False)
    hole = outline(tote, [(283,49),(306,57),(325,82),(334,122),(320,196),(309,116),(302,74)], False)
    alpha = body | (strap & ~hole)
    paint = body & (rows >= 304 - .00026*(cols-251)**2) & (rows <= 619 + .00012*(cols-296)**2)
    shade = (np.asarray(tote.convert('L')) / 126) ** .72
    save_kit('tote', tote, alpha, paint, shade, volume(body, 90), cols, rows + .00012*(cols-255)**2,
             (0,0,514,660), label='单肩包')


if __name__ == '__main__':
    sheep()
    potato()
    jewelry()
    bags()
    photo(1, 332).save(OUT / 'sheep/diamond.jpg', quality=97)
    photo(3, 672).crop((272,100,1090,1110)).save(OUT / 'sheep/finished.jpg', quality=96)
