'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

function Robot() {
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const leftEye = useRef<THREE.Mesh>(null)
  const rightEye = useRef<THREE.Mesh>(null)

  useFrame(({ pointer, clock }, delta) => {
    const smooth = 1 - Math.exp(-delta * 5)
    const t = clock.elapsedTime
    if (body.current) {
      body.current.rotation.y = THREE.MathUtils.lerp(body.current.rotation.y, pointer.x * .28, smooth)
      body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, -pointer.y * .07, smooth)
      body.current.position.y = Math.sin(t * 1.25) * .035 - .12
    }
    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, pointer.x * .52, smooth)
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, -pointer.y * .28, smooth)
    }
    if (leftArm.current) leftArm.current.rotation.z = -.24 + Math.sin(t * 1.1) * .055 - pointer.y * .05
    if (rightArm.current) rightArm.current.rotation.z = .24 - Math.sin(t * 1.1) * .055 + pointer.y * .05
    const eyeX = pointer.x * .035
    const eyeY = pointer.y * .025
    if (leftEye.current) leftEye.current.position.set(-.25 + eyeX, .02 + eyeY, .53)
    if (rightEye.current) rightEye.current.position.set(.25 + eyeX, .02 + eyeY, .53)
  })

  const metal = { color:'#090a0d', metalness:.95, roughness:.16 }
  const silver = { color:'#313640', metalness:.96, roughness:.14 }
  return <group ref={body} position={[.5,-.12,0]} scale={.9}>
    <group ref={head} position={[0,1.28,0]}>
      <RoundedBox args={[1.38,1.05,.82]} radius={.4} smoothness={8}><meshStandardMaterial {...silver}/></RoundedBox>
      <RoundedBox args={[1.02,.57,.12]} radius={.24} smoothness={6} position={[0,-.01,.44]}><meshPhysicalMaterial color="#020204" metalness={.8} roughness={.08} clearcoat={1}/></RoundedBox>
      <mesh ref={leftEye} position={[-.25,.02,.53]}><sphereGeometry args={[.055,24,24]}/><meshStandardMaterial color="#dbeafe" emissive="#60a5fa" emissiveIntensity={5}/></mesh>
      <mesh ref={rightEye} position={[.25,.02,.53]}><sphereGeometry args={[.055,24,24]}/><meshStandardMaterial color="#dbeafe" emissive="#60a5fa" emissiveIntensity={5}/></mesh>
    </group>
    <mesh position={[0,.18,0]} scale={[1.08,1.28,.76]}><sphereGeometry args={[.72,48,48]}/><meshPhysicalMaterial {...metal} clearcoat={1} clearcoatRoughness={.08}/></mesh>
    <mesh position={[0,.18,.57]} scale={[.48,.58,.08]}><sphereGeometry args={[.7,36,36]}/><meshPhysicalMaterial color="#171a21" metalness={.92} roughness={.13} clearcoat={1}/></mesh>
    <group ref={leftArm} position={[-.94,.53,0]} rotation={[0,0,-.24]}>
      <mesh position={[0,-.52,0]}><capsuleGeometry args={[.22,.72,12,28]}/><meshStandardMaterial {...silver}/></mesh>
      <mesh position={[0,-1.05,0]}><sphereGeometry args={[.25,28,28]}/><meshStandardMaterial {...metal}/></mesh>
    </group>
    <group ref={rightArm} position={[.94,.53,0]} rotation={[0,0,.24]}>
      <mesh position={[0,-.52,0]}><capsuleGeometry args={[.22,.72,12,28]}/><meshStandardMaterial {...silver}/></mesh>
      <mesh position={[0,-1.05,0]}><sphereGeometry args={[.25,28,28]}/><meshStandardMaterial {...metal}/></mesh>
    </group>
    <mesh position={[-.34,-1.12,0]}><capsuleGeometry args={[.25,.82,12,28]}/><meshStandardMaterial {...metal}/></mesh>
    <mesh position={[.34,-1.12,0]}><capsuleGeometry args={[.25,.82,12,28]}/><meshStandardMaterial {...metal}/></mesh>
  </group>
}

function Scene(){return <div className="h-full w-full touch-none"><Canvas camera={{position:[0,.12,5],fov:34}} dpr={[1,1.5]} gl={{alpha:true,antialias:true,powerPreference:'high-performance'}}>
  <ambientLight intensity={.7}/><directionalLight position={[4,5,5]} intensity={4.8} color="#ffffff"/><directionalLight position={[-4,2,3]} intensity={2.4} color="#64748b"/><pointLight position={[1,-1,3]} intensity={3.2} color="#2563eb"/>
  <Float speed={1.2} floatIntensity={.12} rotationIntensity={.04}><Robot/></Float>
</Canvas></div>}

export function InteractiveRobotInjector(){
  const [host,setHost]=useState<HTMLDivElement|null>(null)
  useEffect(()=>{
    let layer:HTMLDivElement|null=null
    let legacy:HTMLElement|null=null
    const install=()=>{
      if(layer)return true
      const heading=Array.from(document.querySelectorAll('h2')).find(el=>el.textContent?.replace(/\s+/g,' ').includes('Interactive business journey'))
      const card=heading?.closest('div.group') as HTMLDivElement|null
      if(!card)return false
      const children=Array.from(card.children) as HTMLElement[]
      legacy=children.find(el=>el.className.includes('h-[430px]'))||null
      if(legacy){legacy.style.setProperty('display','none','important');legacy.setAttribute('aria-hidden','true')}
      layer=document.createElement('div')
      layer.dataset.real3dRobot='active'
      layer.style.cssText='position:absolute;inset:0 0 0 38%;z-index:8;pointer-events:auto;touch-action:none;'
      card.appendChild(layer);setHost(layer);return true
    }
    if(!install()){
      const observer=new MutationObserver(()=>{if(install())observer.disconnect()})
      observer.observe(document.body,{childList:true,subtree:true})
      return()=>observer.disconnect()
    }
    return()=>{layer?.remove();if(legacy)legacy.style.removeProperty('display')}
  },[])
  return host?createPortal(<Scene/>,host):null
}
