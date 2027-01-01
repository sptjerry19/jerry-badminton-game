import numpy as np
def fit(W,H,pts,x0):
    X=np.array([p[0] for p in pts],float); U=np.array([p[1] for p in pts],float)
    def proj(q):
        e=q[:3]; yaw,pitch,fov=q[3:]; f=np.array([np.sin(yaw)*np.cos(pitch),np.sin(pitch),-np.cos(yaw)*np.cos(pitch)]); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,f); d=X-e; z=d@f; k=H/2/np.tan(np.radians(fov)/2); return np.c_[W/2+k*(d@r)/z, H/2-k*(d@u)/z]
    q=np.array(x0,float); lam=1e-2
    err=lambda q:(proj(q)-U).ravel()
    for _ in range(400):
        e=err(q); J=np.array([(err(q+np.eye(6)[i]*1e-5)-e)/1e-5 for i in range(6)]).T; A=J.T@J; s=np.linalg.solve(A+lam*np.diag(np.diag(A)),-J.T@e)
        if (err(q+s)**2).sum()<(e**2).sum(): q=q+s; lam*=.5
        else: lam*=3
    yaw,pitch=q[3:5]; f=np.array([np.sin(yaw)*np.cos(pitch),np.sin(pitch),-np.cos(yaw)*np.cos(pitch)]); t=q[:3]+f*(-(q[1]-0.8)/f[1])
    print('eye',q[:3].round(2),'target',t.round(2),'fov',q[5].round(1),'max px err',abs(err(q)).max().round(2))
fit(480,300,[((-3.05,0,1.98),(120.5,200)),((3.05,0,1.98),(299,234.5)),((0,0,1.98),(196,214.7)),((-3.05,0,-1.98),(189,170.5)),((3.05,0,-1.98),(325,188.5)),((0,0,-1.98),(250,179)),((3.05,0,-6.7),(340,162)),((-3.05,1.55,0),(157,145)),((3.05,1.55,0),(318,160))],[4,5,9,-.4,-.3,45])
fit(1440,818,[((-3.05,0,-6.7),(734,330)),((3.05,0,-6.7),(945,370)),((3.05,0,6.7),(648,667)),((-3.05,0,6.7),(347,549)),((-3.05,0,1.98),(537,446)),((3.05,0,1.98),(797,517)),((-3.05,1.55,0),(585,349)),((3.05,1.55,0),(847,401))],[6,9,12,-.4,-.5,45])
