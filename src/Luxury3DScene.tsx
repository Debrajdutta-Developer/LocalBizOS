import { useEffect, useRef } from 'react'
import * as THREE from 'three'

export function Luxury3DScene(){
  const host=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=host.current
    if(!el||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.45))
    renderer.setClearColor(0x000000,0)
    renderer.outputColorSpace=THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)

    const scene=new THREE.Scene()
    const camera=new THREE.PerspectiveCamera(40,1,.1,60)
    camera.position.set(0,0,8.4)

    const root=new THREE.Group();scene.add(root)
    const hero=new THREE.Group();root.add(hero)

    const knotMat=new THREE.MeshPhysicalMaterial({color:0xd0aa55,metalness:.97,roughness:.2,transparent:true,opacity:.28,clearcoat:1,clearcoatRoughness:.08,reflectivity:1})
    const knot=new THREE.Mesh(new THREE.TorusKnotGeometry(1.5,.2,180,20,2,3),knotMat)
    knot.rotation.set(.65,.2,.1);hero.add(knot)

    const glassMat=new THREE.MeshPhysicalMaterial({color:0x28303c,metalness:.18,roughness:.08,transmission:.8,thickness:.8,transparent:true,opacity:.18,ior:1.4,clearcoat:1})
    const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(1.05,5),glassMat)
    orb.scale.set(1.05,.72,1.05);orb.position.set(2.65,-1.2,-1.2);root.add(orb)

    const ringMat=new THREE.MeshBasicMaterial({color:0xe8cb83,transparent:true,opacity:.24})
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2,.013,8,190),ringMat)
    ring.rotation.set(1.15,.25,.2);hero.add(ring)
    const ring2=new THREE.Mesh(new THREE.TorusGeometry(1.86,.007,8,170),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.1}))
    ring2.rotation.set(.3,1.1,.5);hero.add(ring2)

    const count=320,pos=new Float32Array(count*3),sizes=new Float32Array(count)
    for(let i=0;i<count;i++){const r=2.4+Math.random()*4.6,a=Math.random()*Math.PI*2,b=(Math.random()-.5)*Math.PI;pos[i*3]=Math.cos(a)*Math.cos(b)*r;pos[i*3+1]=Math.sin(b)*r*.55;pos[i*3+2]=Math.sin(a)*Math.cos(b)*r;sizes[i]=.5+Math.random()}
    const particlesGeo=new THREE.BufferGeometry();particlesGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));particlesGeo.setAttribute('aSize',new THREE.BufferAttribute(sizes,1))
    const particles=new THREE.Points(particlesGeo,new THREE.PointsMaterial({color:0xd8bd76,size:.02,transparent:true,opacity:.38,sizeAttenuation:true,depthWrite:false}));scene.add(particles)

    const floor=new THREE.Mesh(new THREE.PlaneGeometry(15,15),new THREE.MeshBasicMaterial({color:0xc79b43,transparent:true,opacity:.025,side:THREE.DoubleSide}))
    floor.rotation.x=-Math.PI/2;floor.position.y=-2.8;scene.add(floor)

    scene.add(new THREE.AmbientLight(0xffebbd,1.05))
    const warm=new THREE.PointLight(0xe4b75d,22,15);warm.position.set(3.4,2.2,5);scene.add(warm)
    const cool=new THREE.PointLight(0x6d84c5,8,12);cool.position.set(-4,-1,2);scene.add(cool)

    let tx=0,ty=0,sx=0,sy=0,scrollTarget=0,scrollValue=0,raf=0,last=0
    const pointer=(e:PointerEvent)=>{tx=(e.clientX/innerWidth-.5)*.7;ty=(e.clientY/innerHeight-.5)*.42}
    const scroll=()=>{const max=Math.max(document.documentElement.scrollHeight-innerHeight,1);scrollTarget=Math.min(scrollY/max,1)}
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix()}
    const animate=(t:number)=>{
      raf=requestAnimationFrame(animate);if(t-last<30)return;last=t
      sx+=(tx-sx)*.035;sy+=(ty-sy)*.035;scrollValue+=(scrollTarget-scrollValue)*.05
      hero.rotation.y=sx*.8+scrollValue*.8;hero.rotation.x=.14+sy*.45-scrollValue*.18
      hero.position.x=sx*.5;hero.position.y=-scrollValue*.45
      knot.rotation.z=t*.000055+scrollValue*.35;ring.rotation.z=-t*.000035;ring2.rotation.z=t*.000025
      const pulse=1+Math.sin(t*.00065)*.018;hero.scale.setScalar(pulse)
      orb.rotation.x=t*.00008;orb.rotation.y=-t*.0001;orb.position.x=2.65-sx*.8;orb.position.y=-1.2+sy*.45-scrollValue*.2
      particles.rotation.y=t*.000007+sx*.08;particles.position.y=-scrollValue*.32
      camera.position.x=sx*.22;camera.position.y=-sy*.14;camera.position.z=8.4+scrollValue*.55;camera.lookAt(0,-scrollValue*.18,0)
      warm.position.x=3.4+sx*2.2;warm.position.y=2.2-sy*1.4
      renderer.render(scene,camera)
    }
    addEventListener('pointermove',pointer,{passive:true});addEventListener('scroll',scroll,{passive:true});addEventListener('resize',resize,{passive:true});resize();scroll();raf=requestAnimationFrame(animate)
    return()=>{cancelAnimationFrame(raf);removeEventListener('pointermove',pointer);removeEventListener('scroll',scroll);removeEventListener('resize',resize);particlesGeo.dispose();(particles.material as THREE.Material).dispose();knot.geometry.dispose();knotMat.dispose();orb.geometry.dispose();glassMat.dispose();ring.geometry.dispose();ringMat.dispose();ring2.geometry.dispose();(ring2.material as THREE.Material).dispose();floor.geometry.dispose();(floor.material as THREE.Material).dispose();renderer.dispose();renderer.domElement.remove()}
  },[])
  return <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-75 [mask-image:linear-gradient(to_bottom,black_0%,black_62%,transparent_96%)] [&>canvas]:h-full [&>canvas]:w-full"/>
}
