import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export function Luxury3DScene(){
  const host=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=host.current
    if(!el||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5))
    renderer.setClearColor(0x000000,0)
    renderer.outputColorSpace=THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.1,50)
    camera.position.set(0,0,8)
    const group=new THREE.Group();scene.add(group)
    const knot=new THREE.Mesh(new THREE.TorusKnotGeometry(1.55,.22,150,18,2,3),new THREE.MeshPhysicalMaterial({color:0xc8a454,metalness:.92,roughness:.22,transparent:true,opacity:.24,clearcoat:1,clearcoatRoughness:.12}))
    knot.rotation.x=.65;group.add(knot)
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.25,.012,8,160),new THREE.MeshBasicMaterial({color:0xe5c77c,transparent:true,opacity:.25}))
    ring.rotation.set(1.15,.25,.2);group.add(ring)
    const count=240,pos=new Float32Array(count*3)
    for(let i=0;i<count;i++){const r=2.5+Math.random()*3.8,a=Math.random()*Math.PI*2,b=(Math.random()-.5)*Math.PI;pos[i*3]=Math.cos(a)*Math.cos(b)*r;pos[i*3+1]=Math.sin(b)*r*.55;pos[i*3+2]=Math.sin(a)*Math.cos(b)*r}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
    const stars=new THREE.Points(geo,new THREE.PointsMaterial({color:0xd7bd7b,size:.022,transparent:true,opacity:.42,sizeAttenuation:true}));scene.add(stars)
    scene.add(new THREE.AmbientLight(0xffe6aa,1.3));const light=new THREE.PointLight(0xe6b85e,18,14);light.position.set(3,2,5);scene.add(light)
    let mx=0,my=0,raf=0,last=0
    const pointer=(e:PointerEvent)=>{mx=(e.clientX/innerWidth-.5)*.35;my=(e.clientY/innerHeight-.5)*.2}
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix()}
    const animate=(t:number)=>{raf=requestAnimationFrame(animate);if(t-last<30)return;last=t;group.rotation.y+=(mx-group.rotation.y)*.018;group.rotation.x+=(my-group.rotation.x)*.012;knot.rotation.z=t*.000055;ring.rotation.z=-t*.000035;stars.rotation.y=t*.000008;renderer.render(scene,camera)}
    addEventListener('pointermove',pointer,{passive:true});addEventListener('resize',resize,{passive:true});resize();raf=requestAnimationFrame(animate)
    return()=>{cancelAnimationFrame(raf);removeEventListener('pointermove',pointer);removeEventListener('resize',resize);geo.dispose();(stars.material as THREE.Material).dispose();knot.geometry.dispose();(knot.material as THREE.Material).dispose();ring.geometry.dispose();(ring.material as THREE.Material).dispose();renderer.dispose();renderer.domElement.remove()}
  },[])
  return <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_88%)] [&>canvas]:h-full [&>canvas]:w-full"/>
}
