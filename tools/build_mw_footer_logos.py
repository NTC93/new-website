#!/usr/bin/env python3
"""Use the approved true-alpha MW monogram from wiedeck.de.
Never make white metallic highlights transparent. Preserve all original
alpha samples and the full uncropped artwork, including the ribbon ends.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'site'/'media'
OUT.mkdir(parents=True,exist_ok=True)
source=Image.open(ROOT/'branding'/'mw-monogram-transparent.png').convert('RGBA')
assert source.size==(331,120)
alpha=source.getchannel('A')
assert alpha.getextrema()==(0,255) and alpha.getpixel((0,0))==0
gray=ImageOps.grayscale(source)
# Silver metallic tone for the petrol footer, preserving all shading.
tone=gray.point([min(255,round(128+127*(v/255)**.65)) for v in range(256)])
dark=Image.merge('RGBA',(tone,tone.point(lambda v:min(255,v+3)),tone.point(lambda v:min(255,v+6)),alpha))
assert dark.getchannel('A').tobytes()==alpha.tobytes()
for mode,mark in [('light',source),('dark',dark)]:
    # Preserve the exact source silhouette and aspect ratio.
    mark.save(OUT/f'mw-monogram-{mode}-v2.png',optimize=True)
    check=Image.open(OUT/f'mw-monogram-{mode}-v2.png')
    assert check.getchannel('A').tobytes()==alpha.tobytes()
    print('Verified original alpha and proportions:',mode,check.size)
