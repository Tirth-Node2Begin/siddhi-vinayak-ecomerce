"""The app icon for Android and iPhone: SV on the logo red, until the client sends the logo.  python design/icon.py"""
import glob, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RES = f'{ROOT}/android/app/src/main/res'
RED = (190, 22, 34, 255)


def mark(size, back, part):
    """SV in the middle, [part] of the width wide."""
    n = 1024
    im = Image.new('RGBA', (n, n), back)
    font = ImageFont.truetype(f'{ROOT}/assets/fonts/DMSans-Bold.ttf', 400)
    box = font.getbbox('SV')
    font = font.font_variant(size=int(400 * n * part / (box[2] - box[0])))
    ImageDraw.Draw(im).text((n / 2, n / 2), 'SV', font=font, fill='white', anchor='mm')
    return im.resize((size, size), Image.LANCZOS)


def rounded(im):
    n = im.width * 4
    m = Image.new('L', (n, n))
    ImageDraw.Draw(m).rounded_rectangle((0, 0, n - 1, n - 1), n * .22, fill=255)
    im.putalpha(m.resize(im.size, Image.LANCZOS))
    return im


for name, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    rounded(mark(px, RED, .62)).save(f'{RES}/mipmap-{name}/ic_launcher.png')
    # Android 8 and later cut their own shape out of this one, so it needs more room around it.
    mark(px * 108 // 48, (190, 22, 34, 0), .42).save(f'{RES}/mipmap-{name}/ic_launcher_foreground.png')
for f in glob.glob(f'{ROOT}/ios/Runner/Assets.xcassets/AppIcon.appiconset/*.png'):
    mark(Image.open(f).width, RED, .62).convert('RGB').save(f)
