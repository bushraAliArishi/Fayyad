# Generates launcher icons: the app's own motif (12-dot month wheel around a progress ring).
import math, os
from PIL import Image, ImageDraw

NAVY1=(11,31,58); NAVY2=(20,48,92); GOLD=(216,182,106); GOLDL=(235,212,154); TRACK=(60,86,128); DOT=(120,146,186)
BASE='/home/claude/saveplan-android/res'
SS=4  # supersample

def motif(size, scale):
    """transparent RGBA motif centred in a size x size canvas; scale = motif radius / size"""
    W=size*SS; im=Image.new('RGBA',(W,W),(0,0,0,0)); d=ImageDraw.Draw(im)
    c=W/2; R=scale*W
    # 12 dots, the 12 o'clock one is the gold "current month"
    for i in range(12):
        a=i/12*2*math.pi-math.pi/2
        x=c+math.cos(a)*R; y=c+math.sin(a)*R
        r=R*(0.105 if i==0 else 0.062)
        col=GOLD if i==0 else DOT
        d.ellipse([x-r,y-r,x+r,y+r],fill=col)
    # ring track + gold arc (about 70% spent)
    rr=R*0.66; wd=R*0.2
    ro=rr+wd/2  # PIL draws arc width inward from the box, so the centre line sits at rr
    d.arc([c-ro,c-ro,c+ro,c+ro],0,360,fill=TRACK,width=int(wd))
    d.arc([c-ro,c-ro,c+ro,c+ro],-90,-90+252,fill=GOLD,width=int(wd))
    # round caps
    for ang in (-90,-90+252):
        a=math.radians(ang); x=c+math.cos(a)*rr; y=c+math.sin(a)*rr; r=wd/2
        d.ellipse([x-r,y-r,x+r,y+r],fill=GOLD)
    # centre dot
    r=R*0.17; d.ellipse([c-r,c-r,c+r,c+r],fill=GOLDL)
    return im.resize((size,size),Image.LANCZOS)

def bg(size, shape):
    W=size*SS; im=Image.new('RGBA',(W,W),(0,0,0,0)); px=im.load()
    g=Image.new('RGBA',(W,W))
    gd=ImageDraw.Draw(g)
    for y in range(W):
        t=y/W; col=tuple(int(NAVY1[k]*(1-t)+NAVY2[k]*t) for k in range(3))+(255,)
        gd.line([(0,y),(W,y)],fill=col)
    mask=Image.new('L',(W,W),0); md=ImageDraw.Draw(mask)
    if shape=='round': md.ellipse([0,0,W-1,W-1],fill=255)
    else: md.rounded_rectangle([0,0,W-1,W-1],radius=int(W*0.22),fill=255)
    im.paste(g,(0,0),mask)
    return im.resize((size,size),Image.LANCZOS)

dens={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
for name,m in dens.items():
    d=f'{BASE}/mipmap-{name}'; os.makedirs(d,exist_ok=True)
    # adaptive foreground: 108dp canvas, motif inside the 66dp safe zone (radius ~ 0.27 of canvas)
    s=int(108*m); motif(s,0.27).save(f'{d}/ic_launcher_foreground.png')
    # legacy icons: 48dp
    s=int(48*m)
    for shape,fn in (('sq','ic_launcher.png'),('round','ic_launcher_round.png')):
        b=bg(s,shape); mo=motif(s,0.33); b.alpha_composite(mo); b.save(f'{d}/{fn}')
# a 512 preview for the notes
b=bg(512,'sq'); b.alpha_composite(motif(512,0.33)); b.save('/home/claude/saveplan-android/build/icon_preview.png')
print('icons ok')
