# Launcher icons: a Najdi-triangle crest (the pointed merlon band seen on Najdi walls and doors),
# drawn so it also reads as five bars of a budget chart. Centre peak in gold = the current month.
import os
from PIL import Image, ImageDraw

NAVY1=(30,21,54); NAVY2=(75,47,134); GOLD=(216,182,106); GREEN=(61,170,114); STEEL=(150,125,215); STEEL2=(190,170,240); BLOOM=(222,210,250)
BASE='/home/claude/saveplan-android/res'
SS=4  # supersample

def motif(size, half):
    """transparent RGBA motif centred in a size x size canvas; half = half of the motif width / size.
    A stepped Sadu diamond (the woven rhombus of Najdi and Bedouin textiles). Its lower cells are gold,
    like a budget spent up to a level; the lilac cells (khuzama) are what is left; the single green cell is Saudi green."""
    W=size*SS; im=Image.new('RGBA',(W,W),(0,0,0,0)); d=ImageDraw.Draw(im)
    rows=[1,3,5,7,5,3,1]; n=len(rows)
    full=2*half*W
    gap=full*0.016
    cell=(full-gap*6)/7
    top=(W-(cell*n+gap*(n-1)))/2
    gold_from=3   # rows >= 3 are filled gold
    for r,cnt in enumerate(rows):
        y=top+r*(cell+gap)
        x0=(W-(cell*cnt+gap*(cnt-1)))/2
        for c in range(cnt):
            x=x0+c*(cell+gap)
            if r>=gold_from:
                col=GREEN if r==n-1 else GOLD
            else:
                col=BLOOM if r==0 else STEEL2 if r in (1,2) else STEEL
            d.rounded_rectangle([x,y,x+cell,y+cell],radius=cell*0.16,fill=col)
    return im.resize((size,size),Image.LANCZOS)

def bg(size, shape):
    W=size*SS; im=Image.new('RGBA',(W,W),(0,0,0,0))
    g=Image.new('RGBA',(W,W)); gd=ImageDraw.Draw(g)
    for y in range(W):
        t=y/W; col=tuple(int(NAVY1[k]*(1-t)+NAVY2[k]*t) for k in range(3))+(255,)
        gd.line([(0,y),(W,y)],fill=col)
    mask=Image.new('L',(W,W),0); md=ImageDraw.Draw(mask)
    if shape=='round': md.ellipse([0,0,W-1,W-1],fill=255)
    else: md.rounded_rectangle([0,0,W-1,W-1],radius=int(W*0.22),fill=255)
    im.paste(g,(0,0),mask)
    return im.resize((size,size),Image.LANCZOS)

if __name__=='__main__':
    dens={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
    for name,m in dens.items():
        d=f'{BASE}/mipmap-{name}'; os.makedirs(d,exist_ok=True)
        # adaptive foreground: 108dp canvas, motif inside the 66dp safe zone (half-width <= 0.30 of canvas)
        s=int(108*m); motif(s,0.27).save(f'{d}/ic_launcher_foreground.png')
        s=int(48*m)
        for shape,fn in (('sq','ic_launcher.png'),('round','ic_launcher_round.png')):
            b=bg(s,shape); b.alpha_composite(motif(s,0.31)); b.save(f'{d}/{fn}')
    os.makedirs('/home/claude/saveplan-android/build',exist_ok=True)
    b=bg(512,'sq'); b.alpha_composite(motif(512,0.31)); b.save('/home/claude/saveplan-android/build/icon_preview.png')
    # preview of the adaptive icon under a circular mask (what most launchers show)
    a=Image.new('RGBA',(432,432),(45,27,90,255)); a.alpha_composite(motif(432,0.27))
    m=Image.new('L',(432,432),0); ImageDraw.Draw(m).ellipse([0,0,431,431],fill=255)
    c=Image.new('RGBA',(432,432),(0,0,0,0)); c.paste(a,(0,0),m); c.save('/home/claude/saveplan-android/build/icon_adaptive_round.png')
    print('icons ok')
