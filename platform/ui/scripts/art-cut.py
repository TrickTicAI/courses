#!/usr/bin/env python3
"""Cut a generated sheet of 3D clay icons into the design system's art files.

Adapted from the TrickTic CRM's scripts/dev/art-cut.py (docs/design/assets.md).
The model draws a set of icons in one picture on plain white, so they share one
style. This cuts the sheet into cells, makes the white around each icon
transparent (a flood fill from the cell's edges, so white inside an icon stays),
softens the edge so the icon sits cleanly on dark backgrounds too, trims it,
centres it on a square and saves a 256 px WebP per icon.

    python3 -P platform/ui/scripts/art-cut.py sheet.png 3x3 platform/ui/src/art book video cap ...

Cells are named left to right, top to bottom, as they sit in the picture. Needs Pillow.
"""
import sys
from collections import deque
from PIL import Image, ImageFilter

SIZE = 256
WHITE = 232  # a pixel this light on every channel counts as background
SOFT = 250   # between WHITE and SOFT the edge fades instead of cutting hard


def clear_background(cell: Image.Image) -> Image.Image:
    img = cell.convert('RGBA')
    px = img.load()
    w, h = img.size
    seen = bytearray(w * h)
    bg = bytearray(w * h)
    todo = deque((x, y) for x in range(w) for y in (0, h - 1))
    todo.extend((x, y) for y in range(h) for x in (0, w - 1))
    while todo:
        x, y = todo.popleft()
        if not (0 <= x < w and 0 <= y < h) or seen[y * w + x]:
            continue
        seen[y * w + x] = 1
        r, g, b, _ = px[x, y]
        if min(r, g, b) < WHITE:
            continue
        bg[y * w + x] = 1
        todo.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    mask = Image.new('L', (w, h), 255)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            if bg[y * w + x]:
                r, g, b, _ = px[x, y]
                m = min(r, g, b)
                # near-white background fully clear; the light rim fades
                mp[x, y] = 0 if m >= SOFT else int(255 * (SOFT - m) / (SOFT - WHITE))
    mask = mask.filter(ImageFilter.GaussianBlur(0.7))
    img.putalpha(mask)
    return img


def square(img: Image.Image) -> Image.Image:
    box = img.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if box:
        img = img.crop(box)
    side = int(max(img.size) * 1.04)
    out = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    out.paste(img, ((side - img.width) // 2, (side - img.height) // 2))
    return out.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    sheet, grid, out_dir, *names = sys.argv[1:]
    cols, rows = (int(n) for n in grid.split('x'))
    if len(names) != cols * rows:
        sys.exit(f'{grid} needs {cols * rows} names')
    img = Image.open(sheet)
    cw, ch = img.width // cols, img.height // rows
    for i, name in enumerate(names):
        row, col = divmod(i, cols)
        cell = img.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
        square(clear_background(cell)).save(f'{out_dir}/{name}.webp', 'WEBP', quality=88, method=6)
        print(f'{out_dir}/{name}.webp')


if __name__ == '__main__':
    main()
