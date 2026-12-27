// A printed margin beyond the playable edge. Join the actual perimeter
// vertices so the surround cannot poke through a bank or leave a seam.
// This single unlit ring is excluded from aiming, fog and shadow passes.
import * as THREE from 'three';

export function mapSurround(terrain, bounds) {
  const p=terrain.attributes.position, vertices=[], faces=[];
  const {widthSegments:w,heightSegments:h}=terrain.parameters;
  function edge(i) {
    const x=p.getX(i), z=p.getZ(i);
    vertices.push(x,Math.max(0,p.getY(i)),z,x*3,0,z*3);
  }
  for(let x=0;x<w;x++) edge(x);
  for(let z=0;z<h;z++) edge(z*(w+1)+w);
  for(let x=w;x>0;x--) edge(h*(w+1)+x);
  for(let z=h;z>0;z--) edge(z*(w+1));
  const count=vertices.length/3;
  for(let i=0;i<count;i+=2) {
    const j=(i+2)%count;
    faces.push(i,j,i+1,j,j+1,i+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(faces);
  const material=new THREE.ShaderMaterial({
    uniforms:{halfSize:{value:new THREE.Vector2(bounds.width/2,bounds.depth/2)}},
    vertexShader:`
      varying vec2 chart;
      void main() {
        chart = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 chart;
      uniform vec2 halfSize;
      float line(float t) {
        float aa = max(fwidth(t),.0001);
        return (1.-smoothstep(.23,1.,abs(fract(t+.5)-.5)/aa)) * (1.-smoothstep(.24,.5,aa));
      }
      void main() {
        vec2 off = abs(chart)-halfSize;
        float edge = max(off.x,off.y);
        vec2 p = chart*.035;
        float height = 2.1*sin(p.x+.74*sin(p.y)) + 1.6*cos(p.y+.54*cos(p.x*1.43))
                     + .46*sin(1.6*p.x+1.8*p.y);
        float grid = max(line(chart.x/20.),line(chart.y/20.));
        float rule = 1.-smoothstep(.14,.21+fwidth(edge),edge);
        vec3 paper = vec3(.013,.022,.027);
        vec3 ink = vec3(.012,.021,.022) * (line(height)*.84+grid*.52);
        vec3 color = paper + ink*(1.-smoothstep(90.,360.,edge));
        gl_FragColor = vec4(mix(color,vec3(.24,.20,.12),rule),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const ring=new THREE.Mesh(geo,material);
  ring.name='Siversk chart margin';
  ring.raycast=()=>{};
  return ring;
}
