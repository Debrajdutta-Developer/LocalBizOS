'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

function Robot() {
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const leftEye = useRef<THREE.Mesh>(null)
  const rightEye = useRef<THREE.Mesh>(null)

  const darkMetal = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#08090c', metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.12 }), [])
  const silverMetal = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#666d78', metalness: 1, roughness: 0.13, clearcoat: 1, clearcoatRoughness: 0.08 }), [])
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#8ab4ff', emissiveIntensity: 4.6, roughness: 0.12 }), [])

  useFrame((state, delta) => {
    const p = state.pointer
    const t = state.clock.getElapsedTime()
    const ease = 1 - Math.exp(-delta * 5)

    if (root.current) {
      root.current.rotation.y = THREE.MathUtils.lerp(root.current.rotation.y, p.x * 0.34, ease)
      root.current.rotation.x = THREE.MathUtils.lerp(root.current.rotation.x, -p.y * 0.10, ease)
      root.current.position.y = -0.18 + Math.sin(t * 1.5) * 0.055
    }
    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, p.x * 0.56, ease)
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, -p.y * 0.34, ease)
    }
    if (leftArm.current) leftArm.current.rotation.z = -0.38 + Math.sin(t * 1.15) * 0.09 - p.y * 0.08
    if (rightArm.current) rightArm.current.rotation.z = 0.38 - Math.sin(t * 1.15) * 0.09 + p.y * 0.08
    if (leftEye.current) leftEye.current.position.x = -0.28 + p.x * 0.035
    if (rightEye.current) rightEye.current.position.x = 0.28 + p.x * 0.035
  })

  return (
    <group ref={root} position={[0.6, -0.18, 0]} scale={0.92}>
      <group ref={head} position={[0, 1.32, 0]}>
        <RoundedBox args={[1.52, 1.18, 0.82]} radius={0.42} smoothness={8} material={silverMetal} />
        <RoundedBox args={[1.13, 0.65, 0.13]} radius={0.26} smoothness={6} position={[0, -0.01, 0.46]}>
          <meshPhysicalMaterial color="#020204" metalness={0.9} roughness={0.08} clearcoat={1} />
        </RoundedBox>
        <mesh ref={leftEye} position={[-0.28, 0, 0.54]} material={eyeMat}><sphereGeometry args={[0.052, 24, 24]} /></mesh>
        <mesh ref={rightEye} position={[0.28, 0, 0.54]} material={eyeMat}><sphereGeometry args={[0.052, 24, 24]} /></mesh>
      </group>

      <mesh position={[0, 0.2, 0]} material={darkMetal} scale={[1.18, 1.35, 0.8]}>
        <sphereGeometry args={[0.72, 56, 56]} />
      </mesh>
      <mesh position={[0, 0.11, 0.58]} scale={[0.42, 0.51, 0.09]}>
        <sphereGeometry args={[0.72, 40, 40]} />
        <meshPhysicalMaterial color="#0d1117" metalness={1} roughness={0.16} clearcoat={1} />
      </mesh>

      <group ref={leftArm} position={[-1.02, 0.5, 0]} rotation={[0, 0, -0.38]}>
        <mesh position={[0, -0.58, 0]} material={silverMetal}><capsuleGeometry args={[0.23, 0.88, 12, 28]} /></mesh>
        <mesh position={[0, -1.18, 0]} material={darkMetal}><sphereGeometry args={[0.28, 32, 32]} /></mesh>
      </group>
      <group ref={rightArm} position={[1.02, 0.5, 0]} rotation={[0, 0, 0.38]}>
        <mesh position={[0, -0.58, 0]} material={silverMetal}><capsuleGeometry args={[0.23, 0.88, 12, 28]} /></mesh>
        <mesh position={[0, -1.18, 0]} material={darkMetal}><sphereGeometry args={[0.28, 32, 32]} /></mesh>
      </group>

      <mesh position={[-0.38, -1.18, 0]} material={darkMetal}><capsuleGeometry args={[0.27, 0.9, 12, 28]} /></mesh>
      <mesh position={[0.38, -1.18, 0]} material={darkMetal}><capsuleGeometry args={[0.27, 0.9, 12, 28]} /></mesh>
    </group>
  )
}

function RobotCanvas() {
  return (
    <div className="absolute inset-0">
      <Canvas camera={{ position: [0, 0.12, 5.25], fov: 33 }} dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[4, 5, 5]} intensity={5.2} color="#ffffff" />
        <directionalLight position={[-3, 1, 4]} intensity={2.4} color="#64748b" />
        <pointLight position={[1.5, 1.2, 3]} intensity={3.4} color="#6ea8ff" />
        <pointLight position={[-1.5, -1, 2]} intensity={1.8} color="#ffffff" />
        <Float speed={1.25} rotationIntensity={0.08} floatIntensity={0.18}>
          <Robot />
        </Float>
      </Canvas>
    </div>
  )
}

function PremiumRobotCard() {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[30px] bg-[#030304] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_35%,rgba(62,107,180,.20),transparent_27%),linear-gradient(135deg,rgba(255,255,255,.03),transparent_45%)]" />
      <div className="absolute inset-y-0 right-0 w-[72%] sm:w-[66%]"><RobotCanvas /></div>
      <div className="relative z-20 max-w-[58%] px-7 pt-16 sm:px-9 sm:pt-20">
        <p className="text-[10px] font-bold uppercase tracking-[.26em] text-slate-500 sm:text-xs">Interactive 3D</p>
        <h2 className="mt-4 text-[2.35rem] font-semibold leading-[.96] tracking-[-.05em] sm:text-5xl">Built to<br/>feel alive.</h2>
        <p className="mt-5 max-w-[260px] text-sm leading-6 text-slate-400 sm:text-base sm:leading-7">Move your pointer or finger. The robot follows, floats and reacts in real time.</p>
      </div>
      <div className="absolute bottom-6 left-6 z-20 rounded-2xl border border-white/10 bg-white/[.07] px-4 py-3 backdrop-blur-xl">
        <p className="text-[10px] uppercase tracking-[.18em] text-slate-500">LIVE WEBGL</p>
        <p className="mt-1 text-sm font-semibold">Pointer reactive</p>
      </div>
    </div>
  )
}

export function InteractiveRobotInjector() {
  const [host, setHost] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    let mountedHost: HTMLDivElement | null = null
    let timer: number | undefined

    const install = () => {
      if (mountedHost?.isConnected) return true

      const headings = Array.from(document.querySelectorAll('h2')) as HTMLHeadingElement[]
      const heading = headings.find((el) => el.textContent?.replace(/\s+/g, ' ').trim().includes('Interactive business journey.'))
      if (!heading) return false

      let card: HTMLElement | null = heading.parentElement
      while (card && !String(card.className).includes('min-h-[520px]')) card = card.parentElement
      if (!card) return false

      card.style.position = 'relative'
      card.style.overflow = 'hidden'

      const old = card.querySelector('[data-real-3d-robot]')
      old?.remove()

      const layer = document.createElement('div')
      layer.setAttribute('data-real-3d-robot', 'true')
      layer.className = 'absolute inset-0 z-[80] pointer-events-auto'
      card.appendChild(layer)
      mountedHost = layer
      setHost(layer)
      return true
    }

    install()
    timer = window.setInterval(install, 700)

    return () => {
      if (timer) window.clearInterval(timer)
      mountedHost?.remove()
    }
  }, [])

  return host ? createPortal(<PremiumRobotCard />, host) : null
}
