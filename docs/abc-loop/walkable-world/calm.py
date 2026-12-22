# How much of a picture is calm (nothing drawn), and the biggest calm rectangle. Usage: python3 calm.py picture.png ...
import sys,numpy as np
from PIL import Image,ImageFilter
def lab(p):
    return np.asarray(Image.open(p).convert('RGB').resize((195,422),Image.BOX).filter(ImageFilter.GaussianBlur(.8)).convert('LAB')).astype(float)
def rect(m):
    H,W=m.shape;h=np.zeros(W,int);best=(0,)
    for y in range(H):
        h=np.where(m[y],h+1,0);st=[]
        for x in range(W+1):
            c=h[x] if x<W else 0;s=x
            while st and st[-1][1]>=c:
                s,q=st.pop();a=q*(x-s)
                if a>best[0]: best=(a,s,y-q+1,x-s,q)
            st.append((s,c))
    return best
def calm(p,r=4,T=9):
    a=lab(p);H,W,_=a.shape;mx=np.full((H,W),-1.);
    k=2*r+1
    out=np.zeros((H,W))
    for c in range(3):
        i=Image.fromarray(a[:,:,c].astype('uint8'))
        out=np.maximum(out,np.asarray(i.filter(ImageFilter.MaxFilter(k))).astype(float)-np.asarray(i.filter(ImageFilter.MinFilter(k))))
    return out<T
if __name__=='__main__':
    for p in sys.argv[1:]:
        m=calm(p);b=rect(m);y=int(422*2/3);lo=m[y:];bl=rect(lo)
        print(f"{'/'.join(p.split('/')[-2:]):34s} calm {100*m.mean():3.0f}%  biggest {100*b[0]/m.size:4.1f}% at x{b[1]} y{b[2]} {b[3]}x{b[4]} | lower third calm {100*lo.mean():3.0f}% biggest {100*bl[0]/lo.size:4.1f}% of it")
