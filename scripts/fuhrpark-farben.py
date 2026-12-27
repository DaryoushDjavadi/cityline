"""Farbpalette des Fuhrparks (atlas0.png) in den Stilfarben neu erzeugen: python3 scripts/fuhrpark-farben.py

Der Atlas besteht aus 6 x 6 Feldern zu 128 px, die Modelle zeigen mit ihren UVs in diese Felder.
"""
import numpy as np
from PIL import Image

T = 128
PALETTE = {
    (0, 0): "c9432a", (0, 1): "8f332c", (0, 2): "3b3039", (0, 3): "554753", (0, 4): "glas", (0, 5): "aaa19f",
    (1, 0): "352c34", (1, 1): "ddd3c4", (1, 2): "e8702d", (1, 3): "fff1bf", (1, 4): "f0382c", (1, 5): "fba92b",
    (2, 0): "a98f58", (2, 1): "holz", (2, 2): "56893f", (2, 3): "f6ebd9", (2, 4): "faf6ee", (2, 5): "2f62a6",
    (3, 0): "f5b83a", (3, 1): "2f9c9c", (3, 2): "d3ccc8", (3, 3): "9a5730", (3, 4): "765538", (3, 5): "91877f",
    (4, 0): "3f8cff", (4, 1): "5a9dff", (4, 2): "e3dd45", (4, 3): "7d4b7a", (4, 4): "d8b47a", (4, 5): "riss",
    (5, 0): "f8f4ec",
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)
rng = np.random.default_rng(5)
out = np.zeros((6 * T, 6 * T, 3))
yy, xx = np.mgrid[0:T, 0:T]


def glass() -> np.ndarray:
    """Helles Petrol, nach oben heller, mit zwei schrägen Lichtstreifen je 32 px."""
    tile = np.empty((T, T, 3))
    tile[:] = rgb("4d8da0")
    stripe = (xx + yy) % 42
    tile[(stripe < 7) | ((stripe > 10) & (stripe < 13))] = rgb("8fc0c6")
    return tile


for (row, col), name in PALETTE.items():
    if name in ("glas", "riss"):
        tile = glass()
        if name == "riss":
            old = np.array(Image.open("client/public/models/cityline-cars/atlas1.png").convert("RGB"), float)[4 * T:5 * T, 5 * T:6 * T]
            tile[old.min(axis=2) > 165] = rgb("eef4f2")
    elif name == "holz":
        tile = np.empty((T, T, 3))
        tile[:] = rgb("a86c3e")
        tile[yy % 8 < 1] = rgb("7a4a2b")
    else:
        # ruhige Fläche mit ganz leichter Streuung in 8-px-Feldern
        tile = rgb(name) + np.repeat(np.repeat(rng.integers(-2, 3, (T // 8, T // 8)), 8, 0), 8, 1)[..., None]
    out[row * T:(row + 1) * T, col * T:(col + 1) * T] = tile
Image.fromarray(out.clip(0, 255).astype("uint8")).quantize(128).save("client/public/models/cityline-cars/atlas0.png", optimize=True)
