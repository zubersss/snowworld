import os,sys; HERE=os.path.dirname(os.path.abspath(__file__))+'/'; ROOT=HERE+'../../../'; S=ROOT+'assets/work/beasts/make/'; os.makedirs(S,exist_ok=True); sys.path.insert(0,HERE)
import bpy,numpy as np,sys

q=np.load(S+sys.argv[1]);P,F=q['P'],q['F']; exec(open(HERE+sys.argv[2]).read())   # J: name -> (parent, head, tail)
bpy.ops.wm.read_factory_settings(use_empty=True)
m=bpy.data.meshes.new('m'); Q=P*10; Q=np.c_[Q[:,0],-Q[:,2],Q[:,1]]; m.from_pydata(Q.tolist(),[],F.tolist()); o=bpy.data.objects.new('m',m); bpy.context.collection.objects.link(o)
a=bpy.data.armatures.new('a'); A=bpy.data.objects.new('a',a); bpy.context.collection.objects.link(A); bpy.context.view_layer.objects.active=A; bpy.ops.object.mode_set(mode='EDIT'); c=lambda p:(p[0]*10,-p[2]*10,p[1]*10)
for k,(par,h,t) in J.items(): b=a.edit_bones.new(k); b.head=c(h); b.tail=c(t); b.parent=a.edit_bones[par] if par else None
bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(True); A.select_set(True); bpy.context.view_layer.objects.active=A; print(bpy.ops.object.parent_set(type='ARMATURE_AUTO'))
N=list(J); W=np.zeros((len(P),len(N))); g={v.index:N.index(v.name) for v in o.vertex_groups}
for v in m.vertices:
    for x in v.groups: W[v.index,g[x.group]]=x.weight
s=W.sum(1); print('none',(s<.01).sum()); W/=np.maximum(s,1e-9)[:,None]; np.savez(S+sys.argv[3],P=P,F=F,W=W,names=N)
