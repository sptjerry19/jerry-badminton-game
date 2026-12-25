import sys
from PIL import Image, ImageDraw, ImageFont
S,D=sys.argv[1:3]
font=lambda n: ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf',n)
def sheet(items,cols,w,name,q=80,fs=20):
    h=w*9//16; H=h+fs+8; rows=-(-len(items)//cols); im=Image.new('RGB',(cols*w,rows*H))
    for i,(path,label) in enumerate(items):
        t=Image.open(path).convert('RGB').resize((w,h),Image.LANCZOS); d=ImageDraw.Draw(t); b=d.textbbox((0,0),label,font=font(fs))
        x,y=(i%cols)*w,(i//cols)*H; im.paste(t,(x,y+fs+8)); ImageDraw.Draw(im).text((x+6,y+2),label,font=font(fs),fill=(255,255,255))
    im.save(f'{D}/{name}.jpg',quality=q,optimize=True); print(name,im.size)
C=['jerry','bona','kai','mai']; K=['jerry-outdoor','training-center','professional-arena']
sets=lambda r,c:'B' if (r+c)%2 else 'A'
M=[('','giao','giao'),('-bien-trai','bien-trai','biên trái'),('-bien-phai','bien-phai','biên phải'),('-bien-sau','bien-sau','biên sau'),('-dap','dap','nhảy đập'),('-dau-lai','dau-lai','đấu lại')]
for suf,n,l in M: sheet([(f'{S}/edge/{c}-{k}{suf}.jpg',f'Edge · {c} × {k} · bộ {sets(r,i)} · {l}') for r,c in enumerate(C) for i,k in enumerate(K)],3,640,f'edge-{n}',fs=16)
sheet([(f'{S}/chrome/{c}-{k}{suf}.jpg',f'{c} × {k} · {sets(r,i)} · {l}') for r,c in enumerate(C) for i,k in enumerate(K) for suf,n,l in M],6,400,'chrome-12-cap',78,13)
R=[('thieu-bona','B08-02 · Bona 404'),('ve-sanh-sau-loi','B08-02 · về sảnh sau lỗi'),('bona-sau-thu-lai','B08-02 · sau Thử lại'),('arena-thieu-anh','B08-02 · chặn tệp Arena'),('sanh-mai-bo-b','B08-03 · sảnh, Mai bộ B'),('mai-bo-b','B08-03 · Mai bộ B'),('kai-bo-a-tro-lai','B08-03 · Kai lại bộ A')]
for b in ['edge','chrome']: sheet([(f'{S}/{b}-r/{n}.jpg',f'{b.title()} · {l}') for n,l in R],4,480,f'{b}-phuc-hoi-va-bo-do',fs=15)
