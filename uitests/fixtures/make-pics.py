# Test pictures for the dream board (1.25.0). Not shipped. Run: python3 -I make-pics.py <output folder>
# photo.jpg      1600 x 1200, a smooth picture with some texture (what a phone photo looks like to the shrinker)
# exif6.jpg      stored as 1600 x 1200 landscape with EXIF orientation 6; shown upright it is 1200 x 1600 with four coloured quarters:
#                top-left red, top-right green, bottom-left blue, bottom-right yellow
# alpha.png      400 x 300, the left half fully see-through (with black colour data under it), the right half half see-through red
# noise.jpg      2000 x 1500 of random noise at quality 95 (about as hard to shrink as a picture gets)
# notimage.jpg   a text file named .jpg
# tiny.png       1 x 1
# wide.png       3000 x 20, a very thin strip
# seed-1..4.txt  four small JPEGs (96 x 72) as data addresses, used to seed the board in the contrast pass
import sys, os, random, base64, io
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
random.seed(7)

# photo.jpg: gradient + circles + mild noise
w, h = 1600, 1200
im = Image.new('RGB', (w, h))
px = im.load()
for y in range(h):
    for x in range(w):
        px[x, y] = (int(40 + 180 * x / w), int(60 + 150 * y / h), int(200 - 120 * x / w))
d = ImageDraw.Draw(im)
for i in range(40):
    cx, cy, r = random.randint(0, w), random.randint(0, h), random.randint(30, 160)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)))
im = im.filter(ImageFilter.GaussianBlur(1.2))
im.save(os.path.join(out, 'photo.jpg'), quality=90)

# exif6.jpg
up = Image.new('RGB', (1200, 1600))
d = ImageDraw.Draw(up)
d.rectangle([0, 0, 599, 799], fill=(255, 0, 0))
d.rectangle([600, 0, 1199, 799], fill=(0, 200, 0))
d.rectangle([0, 800, 599, 1599], fill=(0, 0, 255))
d.rectangle([600, 800, 1199, 1599], fill=(255, 255, 0))
stored = up.rotate(90, expand=True)          # counter-clockwise: the file holds it turned, EXIF 6 says "turn it a quarter clockwise to show it"
exif = Image.Exif()
exif[0x0112] = 6
stored.save(os.path.join(out, 'exif6.jpg'), quality=92, exif=exif)

# alpha.png
a = Image.new('RGBA', (400, 300), (0, 0, 0, 0))
d = ImageDraw.Draw(a)
d.rectangle([200, 0, 399, 299], fill=(255, 0, 0, 128))
a.save(os.path.join(out, 'alpha.png'))

# noise.jpg
n = Image.frombytes('RGB', (2000, 1500), bytes(random.getrandbits(8) for _ in range(2000 * 1500 * 3)))
n.save(os.path.join(out, 'noise.jpg'), quality=95)

open(os.path.join(out, 'notimage.jpg'), 'w').write('this is not a picture\n')
Image.new('RGB', (1, 1), (10, 120, 200)).save(os.path.join(out, 'tiny.png'))
Image.new('RGB', (3000, 20), (200, 80, 40)).save(os.path.join(out, 'wide.png'))

# four small pictures for seeding
cols = [((255, 170, 120), (120, 60, 160)), ((120, 200, 255), (20, 80, 140)), ((255, 220, 120), (200, 90, 60)), ((170, 230, 170), (30, 110, 90))]
for i, (c1, c2) in enumerate(cols, 1):
    s = Image.new('RGB', (96, 72))
    p = s.load()
    for y in range(72):
        for x in range(96):
            t = (x / 96 + y / 72) / 2
            p[x, y] = tuple(int(c1[k] * (1 - t) + c2[k] * t) for k in range(3))
    dd = ImageDraw.Draw(s)
    dd.ellipse([30 + i * 3, 14, 62 + i * 3, 46], fill=(255, 255, 255))
    b = io.BytesIO()
    s.save(b, 'JPEG', quality=60)
    open(os.path.join(out, 'seed-%d.txt' % i), 'w').write('data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode())
print('ok')
