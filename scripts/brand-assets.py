"""Build the original GasDocket mark from its three ledger layers."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent / "public" / "brand"
root.mkdir(parents=True, exist_ok=True)
scale = 4
canvas = Image.new("RGBA", (512 * scale, 512 * scale))
draw = ImageDraw.Draw(canvas)

def poly(points, fill):
    draw.polygon([(round(x * scale), round(y * scale)) for x, y in points], fill=fill)

draw.rounded_rectangle((0, 0, 512 * scale - 1, 512 * scale - 1), radius=104 * scale, fill="#111329")
for y, colors in zip((184, 129, 74), (
    ("#254dbe", "#163581"), ("#5444ed", "#3025a3"), ("#b6a3ff", "#8762fc"),
)):
    poly([(91, y + 71), (258, y), (420, y + 71), (258, y + 143)], colors[0])
    poly([(91, y+71), (258, y+143), (420, y+71), (420, y+99),
          (258, y+173), (91, y+99)], colors[1])
poly([(205, 144), (258, 121), (312, 144), (258, 167)], "#ede8ff")
for size in (32, 180, 192, 512):
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(root / f"icon-{size}.png")

from PIL import ImageFont
font_path = Path("/System/Library/Fonts/Avenir Next.ttc")
if font_path.is_file():
    w, h = 1200, 630
    social = Image.new("RGB", (w, h))
    px = social.load()
    for y in range(h):
        for x in range(w):
            glow = max(0, 1 - (((x - 930) / 625) ** 2 + ((y - 300) / 470) ** 2)) ** 2
            px[x, y] = (int(16 + 32*glow), int(17 + 16*glow), int(38 + 65*glow))
    layer = ImageDraw.Draw(social)
    def font(size, heavy=True):
        return ImageFont.truetype(str(font_path), size, index=0 if not heavy else 4)
    for x in range(633, 1180, 39):
        layer.line((x, 44, x, 593), fill="#30274c")
    for y in range(48, 630, 39):
        layer.line((634, y, 1170, y), fill="#30274c")
    mark = canvas.resize((285, 285), Image.Resampling.LANCZOS)
    social.paste(mark, (803, 159), mark)
    layer.text((64, 63), "GASDOCKET  /  CONFIDENTIAL ERC-4337 RECONCILIATION",
               fill="#c4a9ff", font=font(16))
    layer.text((61, 186), "Close the books.", fill="#f9f7ff", font=font(66))
    layer.text((61, 269), "Keep the records", fill="#c7aeff", font=font(59))
    layer.text((61, 339), "private.", fill="#c7aeff", font=font(59))
    layer.line((65, 477, 151, 477), fill="#8860ff", width=4)
    layer.text((64, 504), "Find what a balanced invoice can hide.", fill="#d9d8eb", font=font(26, False))
    social.save(root / "gasdocket-social.png", optimize=True)

    wordmark = Image.new("RGBA", (640, 148))
    wordmark_draw = ImageDraw.Draw(wordmark)
    emblem = canvas.resize((118, 118), Image.Resampling.LANCZOS)
    wordmark.paste(emblem, (14, 15), emblem)
    title_font = font(80)
    wordmark_draw.text((151, 12), "Gas", fill="#191631", font=title_font)
    advance = wordmark_draw.textlength("Gas", font=title_font)
    wordmark_draw.text((151 + advance, 12), "Docket", fill="#6644e7", font=title_font)
    wordmark.save(root / "wordmark.png", optimize=True)
