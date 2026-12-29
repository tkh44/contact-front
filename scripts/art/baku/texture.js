// Baku 0.7.5 Psychoscript, executed after importing the copy.
C.scene.display.shading.color_type='TEXTURE'
const objects=[]
for (const o of D.objects) {
  if (o.type!=='MESH') continue
  const materials=[]
  for (const m of o.data.materials) {
    for (const n of m.node_tree.nodes) {
      if (n.type==='TEX_IMAGE' && n.image.name.endsWith('_Color')) m.node_tree.nodes.active=n
    }
    materials.push([m.name,m.node_tree.nodes.active.image.name])
  }
  objects.push({name:o.name,triangles:o.data.polygons.length,materials,bounds:[...o.bound_box].map(p=>[...p])})
}
return {objects,mode:C.scene.display.shading.color_type,images:[...D.images].map(i=>i.name)}
