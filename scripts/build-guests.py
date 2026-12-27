"""python scripts/build-guests.py /path/to/MakeHuman/base.obj (requires numpy).
Source and CC0 credits in docs/ASSET_LICENSES.md. All clothing and bones authored here.
"""
import sys, json, struct, hashlib
import numpy as np
from math import sin, cos, tau

source = open(sys.argv[1], 'rb').read()
assert hashlib.sha256(source).hexdigest() == '8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c'
nodes, origins = [], []
def bone(name, parent, x, y, z=0):
    origin = np.array([x,y,z])
    if parent is not None:
        nodes[parent].setdefault('children', []).append(len(nodes))
    nodes.append(dict(name=name, translation=(origin-(origins[parent] if parent is not None else 0)).tolist()))
    origins.append(origin)
    return len(nodes)-1

pelvis = bone('Pelvis',None,0,.92)
chest = bone('Chest',pelvis,0,1.04)
head = bone('Head',chest,0,1.48)
points, parts, joints, weights, faces = [], [], [], [], []
def vertex(p,part,a,b=0,w=0):
    # Keep the top of the trouser legs anchored under the coat during strides.
    if part == 2 and a != pelvis and p[1] > .73:
        a,b,w = b,pelvis,min(1,(p[1]-.73)/.15)
    points.append(p)
    parts.append([part,0])
    joints.append([a if w < 1 else 0, b if w > 0 else 0, 0, 0])
    weights.append([1-w,w,0,0])
    return len(points)-1

def loft(rows,part,a,b=0,hinge=0,n=16):
    # bottom to top, elliptical cross-sections, blended across flexion points
    for k,(y,x,z,rx,rz) in enumerate(rows):
        w=max(0,min(1,.5+(y-hinge)/.14)) if hinge else 0
        base=len(points)
        for i in range(n):
            t=i*tau/n
            vertex([x+rx*sin(t),y,z+rz*cos(t)],part,a,b,w)
        if k:
            for i in range(n):
                u,v=base+i,base+(i+1)%n
                faces.extend([[u-n,v-n,u],[u,v-n,v]])
    for i in range(1,n-1):
        start=base-(len(rows)-1)*n
        faces.extend([[start,start+i+1,start+i],[base,base+i,base+i+1]])

def trunk(rows,part):
    loft([(y,0,z,x,d) for y,x,d,z in rows],part,pelvis,chest,1.04,28)
trunk([(.815,.21,.162,0),(.83,.21,.162,0),(.944,.185,.143,0),(1.01,.159,.113,0),
       (1.08,.156,.111,0),(1.17,.175,.118,.002),(1.26,.201,.136,.01),
       (1.32,.202,.13,.008),(1.38,.215,.104,0),(1.42,.175,.081,0),(1.46,.073,.071,0)],1)
trunk([(.83,.173,.117,0),(.90,.174,.118,0),(.94,.165,.111,0)],2)
trunk([(1.41,.085,.078,0),(1.48,.071,.069,0),(1.49,.071,.069,0)],4)
loft([(1.45,0,0,.062,.06),(1.57,0,0,.055,.063)],3,chest,head,1.49)
for side,s in [('L',1),('R',-1)]:
    hip=bone('Hip'+side,pelvis,s*.093,.9)
    knee=bone('Knee'+side,hip,s*.097,.49,.018)
    foot=bone('Ankle'+side,knee,s*.1,.09)
    arm=bone('Shoulder'+side,chest,s*.204,1.35)
    fore=bone('Elbow'+side,arm,s*.258,1.065,-.021)
    def leg(rows,part,a,b=0,h=0):
        loft([(y,s*.098,z,x,d) for y,x,d,z in rows],part,a,b,h)
    leg([(.085,.061,.064,0),(.127,.068,.071,0),(.148,.062,.065,0),(.17,.067,.071,0),
         (.28,.071,.077,-.01),(.36,.076,.085,-.012),(.44,.069,.073,.008),
         (.48,.073,.08,.015),(.515,.074,.084,.012),(.59,.078,.088,.01),
         (.73,.091,.11,.003),(.826,.086,.098,0),(.88,.073,.086,0),(.917,.06,.069,0)],2,knee,hip,.49)
    leg([(0,.065,.147,.071),(.023,.067,.151,.071),(.053,.066,.146,.071),
         (.07,.063,.131,.06),(.094,.056,.091,.023),(.14,.056,.063,0)],4,foot)
    loft([(y,s*x,z,r,d) for y,x,z,r,d in [
        (.77,.275,.026,.043,.047),(.804,.275,.02,.047,.053),(.94,.269,-.006,.055,.063),
        (1.02,.264,-.018,.052,.052),(1.065,.258,-.021,.055,.057),
        (1.10,.253,-.015,.056,.059),(1.23,.231,0,.066,.072),
        (1.335,.211,0,.072,.081),(1.382,.201,0,.062,.072),(1.414,.179,0,.038,.055)]],5,fore,arm,1.065)
    loft([(.756,s*.275,.03,.042,.047),(.79,s*.275,.024,.046,.052)],4,fore)
    loft([(.678,s*.277,.055,.021,.042),(.704,s*.277,.048,.028,.048),
          (.768,s*.275,.03,.03,.036)],4,fore)
    for j,length in enumerate([.056,.072,.081,.074]):
        z=.024+j*.021
        loft([(.683-length,s*.269,z+.022,.007,.007),
              (.692-length,s*.272,z+.021,.01,.01),
              (.656,s*.28,z+.009,.011,.01),
              (.688,s*.277,z,.012,.011)],4,fore,n=8)
    loft([(.664,s*.257,.103,.013,.014),(.727,s*.269,.079,.016,.017)],4,fore,n=8)

# Extract only the face, scalp, jaw and eyes. The neck overlaps the collar.
verts,ids=[],{}
coords=[]
face_uv=[[0,0]]*len(points)
for line in source.decode().splitlines():
    if line.startswith('v '): verts.append(list(map(float,line.split()[1:])))
    if line.startswith('vt '): coords.append(list(map(float,line.split()[1:3])))
    if line.startswith('g '): group=line.split()[1]
    if not line.startswith('f ') or group not in ('body','helper-l-eye','helper-r-eye'): continue
    idx=[tuple(int(k)-1 for k in t.split('/')[:2]) for t in line.split()[1:]]
    if min(verts[i][1] for i,j in idx)<5.84: continue
    for i,j in idx:
        if (i,j) not in ids:
            x,y,z=verts[i]
            u,v=coords[j]
            face_uv.append([(u-.6875)/.3125,(.6875-v)/.4375] if group=="body" and u>.6875 and .25<v<.6875 else [0,0])
            ids[i,j]=vertex([x*.105,1.618+(y-7.28)*.105,(z-.45)*.105],3 if group=='body' else 6,head)
    for i in range(2,len(idx)): faces.append([ids[idx[0]],ids[idx[i-1]],ids[idx[i]]])

data=bytearray()
views,accessors=[],[]
def add(arr,kind,fmt='f'):
    a=np.array(arr,dtype='<f4' if fmt=='f' else '<u2')
    views.append(dict(buffer=0,byteOffset=len(data),byteLength=a.nbytes))
    if kind != "MAT4": views[-1]["target"] = 34963 if kind == "SCALAR" else 34962
    data.extend(a.tobytes())
    data.extend(bytes(-len(data)%4))
    acc=dict(bufferView=len(views)-1,componentType=5126 if fmt=='f' else 5123,count=len(a),type=kind)
    if kind=='VEC3':
        acc.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    accessors.append(acc)
    return len(accessors)-1

matrices=[]
for o in origins:
    mat=np.eye(4)
    mat[3,:3]=-o
    matrices.append(mat)
skin=dict(joints=list(range(len(nodes))),inverseBindMatrices=add(matrices,'MAT4'),skeleton=0)
nodes.append(dict(name='FestivalGuest',mesh=0,skin=0))
p=np.array(points)
f=np.array(faces)
normal=np.zeros_like(p)
cross=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
for i in range(3): np.add.at(normal,f[:,i],cross)
normal/=np.maximum(1e-10,np.linalg.norm(normal,axis=1)[:,None])
attrs=dict(POSITION=add(p,'VEC3'),NORMAL=add(normal,'VEC3'),TEXCOORD_0=add(parts,'VEC2'),TEXCOORD_1=add(face_uv,'VEC2'),
           JOINTS_0=add(joints,'VEC4','H'),WEIGHTS_0=add(weights,'VEC4'))
prim=dict(attributes=attrs,indices=add(f.flatten(),'SCALAR','H'))
doc=dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],nodes=nodes,skins=[skin],
         meshes=[dict(primitives=[prim])],accessors=accessors,bufferViews=views,buffers=[dict(byteLength=len(data))])
header=json.dumps(doc).encode()
header+=b' '*(-len(header)%4)
with open('src/royale/guest.glb','wb') as out:
    out.write(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(data),len(header),b'JSON'))
    out.write(header+struct.pack('<I4s',len(data),b'BIN\0')+data)
print(len(p),'vertices',len(f),'triangles')
