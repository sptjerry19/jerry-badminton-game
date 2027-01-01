import sys
from PIL import Image
part,ids,out=sys.argv[1],sys.argv[2].split(','),sys.argv[3]; d='work/3d/td-001/lab/'
ims=[Image.open(f'{d}{part}-{i}.png').convert('RGB') for i in ids]; o=Image.new('RGB',(ims[0].width,sum(i.height for i in ims))); y=0
for i in ims: o.paste(i,(0,y)); y+=i.height
o.save(d+out,quality=92)
