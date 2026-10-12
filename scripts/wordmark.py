# Turn the word "tekgişe" set in Bricolage Grotesque (weight 800, width 75) into one SVG path,
# so the logo does not depend on a web font being loaded.
import json
import sys
import urllib.request
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

here = Path(__file__).parent
src = here / "bricolage.ttf"
if not src.exists():
    url = "https://github.com/google/fonts/raw/main/ofl/bricolagegrotesque/BricolageGrotesque%5Bopsz%2Cwdth%2Cwght%5D.ttf"
    urllib.request.urlretrieve(url, src)

font = instancer.instantiateVariableFont(TTFont(src), {"wght": 800, "wdth": 75, "opsz": 96})
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font["head"].unitsPerEm


def outline(text, tracking=0):
    pen = SVGPathPen(glyphs)
    bounds = BoundsPen(glyphs)
    x = 0
    for ch in text:
        name = cmap[ord(ch)]
        # Flip the y axis: fonts point up, SVG points down.
        for target in (pen, bounds):
            glyphs[name].draw(TransformPen(target, (1, 0, 0, -1, x, 0)))
        x += glyphs[name].width + tracking
    return {"d": pen.getCommands(), "bounds": bounds.bounds, "advance": x, "upm": upm}


out = {"word": outline("tekgişe", -8), "t": outline("t")}
json.dump(out, sys.stdout)
