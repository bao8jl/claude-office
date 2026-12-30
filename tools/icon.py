# Vẽ biểu tượng app: ngôi nhà văn phòng nhỏ có cửa sổ sáng đèn.
from PIL import Image, ImageDraw
S=1024
im=Image.new("RGBA",(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
d.rounded_rectangle((40,40,984,984),220,fill=(58,48,74,255))
d.polygon([(512,180),(850,370),(512,560),(174,370)],fill=(240,166,106,255))
d.polygon([(174,370),(512,560),(512,850),(174,660)],fill=(217,119,87,255))
d.polygon([(850,370),(512,560),(512,850),(850,660)],fill=(178,86,62,255))
for i in range(2):
    x=232+i*140; y=450+i*79
    d.polygon([(x,y),(x+92,y+52),(x+92,y+162),(x,y+110)],fill=(255,232,170,255))
    x=560+i*140; y=602-i*79
    d.polygon([(x,y),(x+92,y-52),(x+92,y+58),(x,y+110)],fill=(255,214,130,255))
im.save("src-tauri/icons/icon.png"); im.save("src-tauri/icons/icon.ico",sizes=[(s,s) for s in (16,24,32,48,64,128,256)])
