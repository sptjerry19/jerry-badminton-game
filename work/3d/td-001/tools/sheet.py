# Contact sheet: python sheet.py <out.jpg> <cell> <columns> <picture…>
import sys
from PIL import Image
out,n,cols=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=sys.argv[4:]
im=Image.new('RGB',(n*cols,n*((len(fs)+cols-1)//cols)))
for i,f in enumerate(fs): im.paste(Image.open(f).convert('RGB').resize((n,n),Image.LANCZOS),(i%cols*n,i//cols*n))
im.save(out,quality=88)
