import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export function Luxury3DScene(){
  const host=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=host.current
    if(!el||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.35))
    renderer.setSize(el.clientWidth,el.clientHeight,false)
    renderer.outputColorSpace=THREE.SRGBColorSpace
    renderer.toneMapping=THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure=.78
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)

    const scene=new THREE.Scene()
    scene.fog=new THREE.FogExp2(0x06070a,.055)
    const pmrem=new THREE.PMREMGenerator(renderer)
    scene.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture
    const camera=new THREE.PerspectiveCamera(34,1,.1,60)
    camera.position.set(4.7,2.5,9.8)
    camera.lookAt(.25,.45,0)

    const stage=new THREE.Group();stage.position.set(1.7,-.55,-1.4);scene.add(stage)
    const marble=new THREE.MeshStandardMaterial({color:0x08090c,metalness:.16,roughness:.17,envMapIntensity:1.4})
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(24,18),marble);floor.rotation.x=-Math.PI/2;floor.position.y=-1.15;floor.receiveShadow=true;scene.add(floor)

    const base=new THREE.Mesh(new THREE.CylinderGeometry(2.65,2.78,.34,96),new THREE.MeshStandardMaterial({color:0x111216,metalness:.72,roughness:.24,envMapIntensity:1.7}))
    base.position.y=-.96;base.castShadow=true;base.receiveShadow=true;stage.add(base)
    const trim=new THREE.Mesh(new THREE.TorusGeometry(2.42,.028,12,180),new THREE.MeshPhysicalMaterial({color:0xc6a35a,metalness:1,roughness:.16,clearcoat:1,envMapIntensity:2.1}))
    trim.rotation.x=Math.PI/2;trim.position.y=-.77;stage.add(trim)

    const glassMat=new THREE.MeshPhysicalMaterial({color:0x20242c,metalness:.08,roughness:.08,transmission:.72,thickness:.8,transparent:true,opacity:.8,ior:1.45,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.8})
    const monoliths=[[-1.05,.1,-.3,.76,3.2,.52],[.12,.4,.25,.92,4.05,.58],[1.34,.02,-.1,.72,3.25,.5]] as const
    for(const [x,y,z,w,h,d] of monoliths){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d,4,8,4),glassMat);m.position.set(x,y,z);m.rotation.y=x*.08;m.castShadow=true;m.receiveShadow=true;stage.add(m)}

    const metal=new THREE.MeshPhysicalMaterial({color:0xd0ad62,metalness:1,roughness:.12,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:2.3})
    const hero=new THREE.Mesh(new THREE.SphereGeometry(.78,96,64),metal);hero.position.set(.2,.46,1.05);hero.scale.set(1,.82,1);hero.castShadow=true;stage.add(hero)
    const halo=new THREE.Mesh(new THREE.TorusGeometry(1.34,.025,16,220),metal);halo.position.copy(hero.position);halo.rotation.set(1.12,.18,.18);stage.add(halo)
    const halo2=new THREE.Mesh(new THREE.TorusGeometry(1.63,.009,8,220),new THREE.MeshBasicMaterial({color:0xe5ca8d,transparent:true,opacity:.5}));halo2.position.copy(hero.position);halo2.rotation.set(.35,.9,.12);stage.add(halo2)

    const key=new THREE.SpotLight(0xffd58a,44,18,.48,.72,1.3);key.position.set(-3.2,5.8,5.5);key.target.position.set(.3,.2,0);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key,key.target)
    const rim=new THREE.PointLight(0x7697ff,18,12,2);rim.position.set(4.7,2.4,-2.4);scene.add(rim)
    const warm=new THREE.PointLight(0xdcae56,11,10,2);warm.position.set(-4,.3,1.8);scene.add(warm)
    scene.add(new THREE.HemisphereLight(0xa6b7d7,0x080604,1.15))

    let mx=0,my=0,scroll=window.scrollY,raf=0,last=0
    const pointer=(e:PointerEvent)=>{mx=(e.clientX/innerWidth-.5);my=(e.clientY/innerHeight-.5)}
    const onScroll=()=>{scroll=window.scrollY}
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/Math.max(h,1);camera.updateProjectionMatrix()}
    const clock=new THREE.Clock()
    const animate=(t:number)=>{raf=requestAnimationFrame(animate);if(t-last<32)return;last=t;const s=clock.getElapsedTime();stage.rotation.y+=(mx*.07-stage.rotation.y)*.025;stage.rotation.x+=(-my*.025-stage.rotation.x)*.02;hero.position.y=.46+Math.sin(s*.52)*.035;halo.rotation.z=s*.055;halo2.rotation.z=-s*.035;camera.position.x+=(4.7+mx*.28-camera.position.x)*.018;camera.position.y+=(2.5-my*.12-Math.min(scroll/5000,.32)-camera.position.y)*.018;camera.lookAt(.25,.35,0);renderer.render(scene,camera)}
    addEventListener('pointermove',pointer,{passive:true});addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',resize,{passive:true});resize();raf=requestAnimationFrame(animate)
    return()=>{cancelAnimationFrame(raf);removeEventListener('pointermove',pointer);removeEventListener('scroll',onScroll);removeEventListener('resize',resize);scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose())}});pmrem.dispose();renderer.dispose();renderer.domElement.remove()}
  },[])
  return <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-[.76] [mask-image:linear-gradient(to_bottom,black_0%,black_68%,transparent_96%)] [&>canvas]:h-full [&>canvas]:w-full"/>
}
