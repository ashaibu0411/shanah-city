"""Generate original Q1 printing sheets and protected preview data.
Requires reportlab, pillow and pymupdf for regeneration only; no runtime dependency.
All artwork is original geometry. No external artwork, photos or child data.
"""
from pathlib import Path
import base64, io, json
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from PIL import Image
import fitz

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/lib/kids-coloring-assets"
OUT.mkdir(exist_ok=True)
LESSONS = [
    ("God made the world", "Genesis 1:1-31", "Color the sun, clouds, tree and flowers.", "Thank God for the world He made."),
    ("Noah and the ark", "Genesis 6:9-9:17", "Color the ark and every band of the rainbow.", "God keeps His promises."),
    ("Joseph shares grain", "Genesis 42-45", "Color the baskets of grain and the sacks.", "We can choose forgiveness and kindness."),
    ("David trusts God", "1 Samuel 17", "Color the shield and five stones.", "God helps us be brave."),
    ("Daniel and the lions", "Daniel 6", "Color the lion and the quiet night sky.", "We can pray every day."),
    ("The lost sheep", "Luke 15:1-7", "Color the sheep and the grassy hillside.", "Jesus cares for each one of us."),
    ("Zacchaeus in the tree", "Luke 19:1-10", "Color the tree and Zacchaeus on the branch.", "Jesus' love changes us."),
    ("The good Samaritan", "Luke 10:25-37", "Color the donkey, water jar and bandage.", "We can show kindness to our neighbors."),
    ("Jesus calms the storm", "Mark 4:35-41", "Color the boat, waves and clouds.", "Jesus is with us when we are afraid."),
    ("Loaves and fish", "John 6:1-13", "Color the five loaves, two fish and basket.", "We can share what we have."),
    ("Jesus welcomes children", "Mark 10:13-16", "Color the hearts and children.", "Children are precious to Jesus."),
    ("Palm Sunday", "Matthew 21:1-11", "Color the donkey, palm branches and path.", "Jesus is our King."),
    ("The empty tomb", "Matthew 28:1-10", "Color the garden, stone and empty tomb.", "Jesus is alive!"),
]

def ellipse(c, x,y,rx,ry,fill=1): c.ellipse(x-rx,y-ry,x+rx,y+ry,stroke=1,fill=fill)
def circle(c,x,y,r,fill=1): ellipse(c,x,y,r,r,fill)
def line(c,*pts): 
    p=c.beginPath();p.moveTo(*pts[0])
    for pt in pts[1:]:p.lineTo(*pt)
    c.drawPath(p)
def poly(c,*pts):
    p=c.beginPath();p.moveTo(*pts[0])
    for pt in pts[1:]:p.lineTo(*pt)
    p.close();c.drawPath(p,stroke=1,fill=1)
def path(c,start,segments,closed=True):
    p=c.beginPath();p.moveTo(*start)
    for seg in segments:
        if len(seg)==2:p.lineTo(*seg)
        else:p.curveTo(*seg)
    if closed:p.close()
    c.drawPath(p,stroke=1,fill=int(closed))
def cloud(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    path(c,(0,0),[(-18,12,-12,35,9,33),(10,58,51,60,60,35),(82,45,99,24,89,9),(80,-6,62,-5,0,0)])
    c.restoreState()
def sun(c,x,y,r):
    import math
    circle(c,x,y,r)
    for i in range(12):
        a=i*math.pi/6;line(c,(x+(r+10)*math.cos(a),y+(r+10)*math.sin(a)),(x+(r+25)*math.cos(a),y+(r+25)*math.sin(a)))
def ground(c):
    path(c,(20,80),[(110,135,180,50,260,90),(320,125,385,110,430,80)],False)
def flower(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    line(c,(0,0),(0,38))
    path(c,(0,13),[(-28,15,-27,34,0,25),(5,29,19,39,24,30),(22,18,8,15,0,13)])
    for dx,dy in [(0,52),(-14,41),(14,41),(-9,25),(9,25)]:ellipse(c,dx,dy,9,11)
    circle(c,0,40,9);c.restoreState()
def tree(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    poly(c,(-23,0),(-15,92),(-54,116),(-42,132),(-6,107),(13,150),(35,140),(14,91),(24,0))
    path(c,(-85,98),[(-118,125,-99,175,-72,175),(-82,220,-30,245,-3,218),(21,259,76,220,73,191),(119,194,132,132,95,111),(80,83,22,83,9,104),(-17,86,-65,76,-85,98)])
    c.restoreState()
def waves(c,y):
    for n in range(3):
        p=c.beginPath();p.moveTo(15,y+n*22)
        for x in range(15,435,60): p.curveTo(x+15,y+n*22+18,x+45,y+n*22-18,x+60,y+n*22)
        c.drawPath(p)
def boat(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    path(c,(-128,0),[(128,0),(101,-42,76,-62,0,-62),(-74,-62,-107,-28,-128,0)])
    line(c,(0,0),(0,151));poly(c,(-12,12),(-12,140),(-105,12));poly(c,(12,18),(12,126),(96,18));c.restoreState()
def heart(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    path(c,(0,-40),[(-12,-24,-76,11,-44,43),(-27,59,-9,48,0,32),(13,50,37,59,49,36),(78,8,15,-29,0,-40)])
    c.restoreState()
def person(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    poly(c,(-28,70),(28,70),(39,4),(-39,4));poly(c,(-24,4),(-5,4),(-5,-35),(-26,-35));poly(c,(5,4),(24,4),(26,-35),(5,-35))
    path(c,(-26,65),[(-49,60,-66,37,-55,28),(-46,25,-35,40,-24,43)],True)
    path(c,(26,65),[(49,60,66,37,55,28),(46,25,35,40,24,43)],True)
    circle(c,0,102,29);path(c,(-28,109),[(-35,144,35,149,29,105),(4,123,-5,105,-28,109)])
    circle(c,-10,100,2);circle(c,10,100,2);path(c,(-9,89),[(-5,82,5,82,9,89)],False);c.restoreState()
def donkey(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    for px in [-75,-42,55,78]:c.roundRect(px,-82,16,92,7,stroke=1,fill=1)
    ellipse(c,0,5,100,56)
    path(c,(-93,22),[(-139,28,-153,2,-143,-9),(-128,-6,-126,10,-105,8)])
    poly(c,(50,20),(78,112),(112,102),(115,18))
    ellipse(c,116,95,38,54)
    ellipse(c,99,151,13,40);ellipse(c,126,153,13,41)
    ellipse(c,131,75,28,18);circle(c,123,111,3);circle(c,144,76,2)
    c.restoreState()
def fish(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    poly(c,(-40,0),(-92,40),(-92,-40))
    path(c,(-60,0),[(-15,65,65,51,88,0),(50,-48,-16,-57,-60,0)])
    circle(c,46,12,5);path(c,(29,-24),[(10,-4,13,24,29,31)],False);c.restoreState()
def loaf(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    ellipse(c,0,0,52,28)
    for px in [-24,0,24]:path(c,(px-7,-9),[(px+2,0,px-3,12,px+9,15)],False)
    c.restoreState()
def basket(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    path(c,(-103,15),[(-77,-72,77,-72,103,15)])
    ellipse(c,0,15,103,23)
    for a in [-55,-27,0,27,55]:line(c,(a,0),(a*.75,-40))
    line(c,(-80,-17),(80,-17));c.restoreState()
def palm(c,x,y,s=1):
    c.saveState();c.translate(x,y);c.scale(s,s)
    path(c,(0,0),[(-5,75,0,145,26,228)],False)
    for a in range(5):
        yy=52+a*28;xx=a*3
        path(c,(xx,yy),[(xx-58,yy+5,xx-68,yy+48,xx-52,yy+60),(xx-27,yy+40,xx-19,yy+22,xx,yy)])
        path(c,(xx,yy+8),[(xx+63,yy+22,xx+67,yy+57,xx+54,yy+68),(xx+30,yy+51,xx+19,yy+29,xx,yy+8)])
    c.restoreState()

def draw(c,i):
    if i==0:
        sun(c,330,365,42);cloud(c,42,344,.8);cloud(c,191,378,.6);ground(c);tree(c,207,100,.92)
        for x,y,s in [(58,73,1),(119,110,.75),(337,84,1),(389,112,.7)]:flower(c,x,y,s)
    elif i==1:
        for r in [170,150,130,110,90]:c.arc(225-r,170-r,225+r,170+r,0,180)
        cloud(c,44,240,.55);cloud(c,338,240,.52)
        path(c,(45,145),[(405,145),(365,70,319,67,225,67),(120,67,85,89,45,145)])
        c.rect(120,145,210,70,stroke=1,fill=1);poly(c,(100,215),(225,270),(350,215));c.rect(202,145,45,56,stroke=1,fill=1)
        for x in [154,295]:circle(c,x,181,14)
        waves(c,32)
    elif i==2:
        cloud(c,45,361,.65);sun(c,349,360,32);ground(c)
        for x,y,s in [(114,135,1.0),(280,145,1.05)]:
            c.saveState();c.translate(x,y);c.scale(s,s)
            path(c,(-64,0),[(-93,61,-60,104,-25,120),(-49,149,-29,161,0,149),(29,161,49,149,25,120),(60,104,93,61,64,0),(28,-24,-29,-24,-64,0)])
            line(c,(-28,120),(28,120))
            for a in [-26,0,26]:ellipse(c,a,45,8,19)
            c.restoreState()
        basket(c,220,70,.85)
        for x in [160,190,220,250,280]:ellipse(c,x,96,12,24)
    elif i==3:
        ground(c);cloud(c,30,360,.8);sun(c,335,360,35)
        path(c,(110,120),[(110,286),(225,335),(340,286),(340,120),(314,76,260,39,225,24),(178,51,140,83,110,120)])
        path(c,(145,132),[(145,263),(225,298),(305,263),(305,132),(280,81,252,68,225,57),(188,75,164,100,145,132)])
        circle(c,225,180,45)
        for x,y,r in [(64,97,20),(108,66,17),(160,87,15),(340,55,18),(395,84,22)]:circle(c,x,y,r)
    elif i==4:
        circle(c,352,377,32);cloud(c,25,350,.65);ground(c)
        for x,y in [(90,382),(175,353),(253,391)]:poly(c,(x,y+12),(x+4,y+3),(x+14,y),(x+4,y-4),(x,y-13),(x-4,y-4),(x-14,y),(x-4,y+3))
        ellipse(c,250,138,111,72)
        for x in [181,222,300,341]:c.roundRect(x-15,58,30,88,13,stroke=1,fill=1)
        path(c,(350,148),[(404,152,409,216,377,223),(361,233,352,218,368,208)],False);ellipse(c,375,218,15,11)
        circle(c,153,232,83)
        for x,y in [(94,288),(153,311),(211,288),(235,237),(211,181),(153,150),(95,181),(70,237)]:circle(c,x,y,22)
        circle(c,153,232,61);circle(c,113,280,18);circle(c,193,280,18);circle(c,133,245,4);circle(c,173,245,4)
        ellipse(c,153,216,29,19);poly(c,(143,225),(163,225),(153,216));path(c,(132,209),[(142,194,150,198,153,207),(160,197,168,196,176,209)],False)
    elif i==5:
        sun(c,328,370,35);cloud(c,39,353,.85);ground(c)
        for x in [145,185,258,297]:c.roundRect(x-12,88,24,94,10,stroke=1,fill=1)
        for x,y in [(151,197),(175,235),(224,249),(270,239),(304,203),(285,157),(228,145),(177,153)]:circle(c,x,y,44)
        ellipse(c,120,230,44,57);ellipse(c,70,250,22,12);ellipse(c,162,250,21,12);circle(c,107,239,4);circle(c,133,239,4);path(c,(105,212),[(113,202,127,203,136,213)],False)
        for x,y in [(48,80),(373,55),(390,124)]:flower(c,x,y,.8)
    elif i==6:
        sun(c,350,370,33);ground(c);tree(c,200,75,1.22);line(c,(206,204),(302,204));person(c,272,228,.68)
        line(c,(36,73),(75,120),(113,73));c.rect(47,32,56,41,stroke=1,fill=1);c.rect(66,32,17,23,stroke=1,fill=1)
    elif i==7:
        sun(c,352,362,35);cloud(c,47,355,.8);ground(c);donkey(c,220,186,.95)
        c.roundRect(54,45,89,52,18,stroke=1,fill=1);c.roundRect(82,54,33,34,5,stroke=1,fill=1)
        path(c,(333,44),[(311,84,326,114,342,129),(342,143),(369,143),(369,129),(388,107,405,74,382,44),(366,31,346,31,333,44)])
        path(c,(367,116),[(412,132,416,76,382,70)],False)
    elif i==8:
        cloud(c,31,355,1.05);cloud(c,220,365,1.5)
        poly(c,(85,325),(57,270),(84,270),(53,209),(120,282),(89,282),(115,325));waves(c,80);boat(c,245,194,.98)
    elif i==9:
        cloud(c,40,358,.7);sun(c,350,365,37)
        fish(c,145,298,.95);fish(c,310,281,.88)
        basket(c,225,110,1.55)
        for x,y in [(155,145),(225,156),(296,145),(186,203),(265,207)]:loaf(c,x,y,.73)
    elif i==10:
        heart(c,225,343,1.2);person(c,115,159,.95);person(c,335,146,.92);person(c,225,85,.8)
        for x,y in [(44,342),(398,330)]:heart(c,x,y,.47)
        ground(c)
    elif i==11:
        palm(c,55,70,1.1);palm(c,388,60,1.1);donkey(c,220,186,.85)
        path(c,(104,65),[(166,104,287,104,346,65),(311,25,133,25,104,65)])
        sun(c,225,371,31)
    elif i==12:
        sun(c,337,374,34);cloud(c,35,355,.75);ground(c)
        path(c,(55,76),[(33,195,91,309,228,311),(355,314,403,209,390,76),(55,76)])
        path(c,(142,76),[(142,175,144,249,225,249),(306,249,308,175,308,76),(142,76)])
        # white opening remains colorable, with distinct stone rolled aside
        ellipse(c,351,117,62,75)
        for x,y,s in [(45,55,.7),(114,45,.62),(414,64,.75)]:flower(c,x,y,s)
        line(c,(172,93),(270,93))
    else:raise ValueError(i)

for i,(title,passage,instruction,truth) in enumerate(LESSONS):
    buf=io.BytesIO()
    c=canvas.Canvas(buf,pagesize=letter,pageCompression=1,invariant=1)
    c.setTitle(f"Shanah Kids - {title}");c.setAuthor("Shanah City")
    c.setStrokeColorRGB(0,0,0);c.setFillColorRGB(0,0,0)
    c.setFont("Helvetica-Bold",11);c.drawString(45,750,"SHANAH KIDS  |  BIBLE STORY COLORING")
    c.setFont("Helvetica-Bold",26);c.drawString(45,708,title)
    c.setFont("Helvetica",14);c.drawString(45,681,passage)
    c.setFont("Helvetica",12);c.drawString(45,653,instruction)
    c.setStrokeColorRGB(0,0,0);c.setFillColorRGB(1,1,1);c.setLineWidth(1.2);c.roundRect(45,160,522,468,14,stroke=1,fill=0)
    c.saveState();c.translate(53,181);c.scale(1.12,1.05)
    c.setLineWidth(3.2);c.setLineCap(1);c.setLineJoin(1);draw(c,i);c.restoreState()
    c.setFillColorRGB(0,0,0);c.setFont("Helvetica-Bold",16);c.drawCentredString(306,124,truth)
    c.setFont("Helvetica",12);c.drawString(45,78,"Name (optional): ______________________________")
    c.setFont("Helvetica",9);c.drawString(45,44,"Q1 2027  |  Week %02d  |  Print at actual size on US Letter paper."%(i+1))
    c.showPage();c.save()
    pdf=buf.getvalue();doc=fitz.open(stream=pdf,filetype="pdf")
    assert len(doc)==1 and doc[0].rect.width==612 and doc[0].rect.height==792
    preview_buffer=io.BytesIO()
    raw=doc[0].get_pixmap(matrix=fitz.Matrix(1,1),colorspace=fitz.csGRAY,alpha=False).tobytes("png")
    Image.open(io.BytesIO(raw)).quantize(colors=16).save(preview_buffer,format="PNG",optimize=True)
    preview=preview_buffer.getvalue()
    # Protected route serves these generated bytes; neither previews nor PDFs are public static URLs.
    (OUT/f"week-{i+1:02d}.json").write_text(json.dumps({"pdf":base64.b64encode(pdf).decode(),"png":base64.b64encode(preview).decode()},separators=(",",":"))+"\n")
    print(f"Week {i+1:02d}: {len(pdf)} bytes PDF, {len(preview)} bytes preview")
