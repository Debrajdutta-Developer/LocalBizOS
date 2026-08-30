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

  const darkMetal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#111318', metalness: 0.96, roughness: 0.18 }), [])
  const midMetal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2f38', metalness: 0.92, roughness: 0.2 }), [])
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#93c5fd', emissive: '#60a5fa', emissiveIntensity: 3.2, metalness: 0.1, roughness: 0.2 }), [])

  useFrame((state, delta) => {
    const p = state.pointer
    const t = state.clock.getElapsedTime()
    const ease = 1 - Math.exp(-delta * 4.5)

    if (root.current) {
      root.current.rotation.y = THREE.MathUtils.lerp(root.current.rotation.y, p.x * 0.24, ease)
      root.current.rotation.x = THREE.MathUtils.lerp(root.current.rotation.x, -p.y * 0.08, ease)
      root.current.position.y = THREE.MathUtils.lerp(root.current.position.y, Math.sin(t * 1.35) * 0.05, ease)
    }
    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.lerp(head.current.rotation.y, p.x * 0.42, ease)
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, -p.y * 0.24, ease)
    }
    if (leftArm.current) leftArm.current.rotation.z = -0.32 + Math.sin(t * 1.2) * 0.06 - p.y * 0.05
    if (rightArm.current) rightArm.current.rotation.z = 0.32 - Math.sin(t * 1.2) * 0.06 + p.y * 0.05
  })

  return (
    <group ref={root} position={[0.55, -0.15, 0]} scale={0.92}>
      <group ref={head} position={[0, 1.28, 0]}>
        <RoundedBox args={[1.55, 1.2, 0.78]} radius={0.48} smoothness={6} material={midMetal} />
        <RoundedBox args={[1.08, 0.62, 0.12]} radius={0.26} smoothness={5} position={[0, -0.02, 0.42]}>
          <meshStandardMaterial color="#050608" metalness={0.75} roughness={0.12} />
        </RoundedBox>
        <mesh position={[-0.28, 0, 0.5]} material={eyeMat}><sphereGeometry args={[0.055, 24, 24]} /></mesh>
        <mesh position={[0.28, 0, 0.5]} material={eyeMat}><sphereGeometry args={[0.055, 24, 24]} /></mesh>
      </group>

      <mesh position={[0, 0.2, 0]} material={darkMetal} scale={[1.18, 1.35, 0.78]}>
        <sphereGeometry args={[0.72, 48, 48]} />
      </mesh>
      <mesh position={[0, 0.12, 0.56]} scale={[0.42, 0.5, 0.08]}>
        <sphereGeometry args={[0.72, 36, 36]} />
        <meshStandardMaterial color="#0b1220" metalness={0.85} roughness={0.22} />
      </mesh>

      <group ref={leftArm} position={[-1.02, 0.48, 0]} rotation={[0, 0, -0.32]}>
        <mesh position={[0, -0.58, 0]} material={midMetal}><capsuleGeometry args={[0.24, 0.86, 10, 24]} /></mesh>
        <mesh position={[0, -1.18, 0]} material={darkMetal}><sphereGeometry args={[0.28, 28, 28]} /></mesh>
      </group>
      <group ref={rightArm} position={[1.02, 0.48, 0]} rotation={[0, 0, 0.32]}>
        <mesh position={[0, -0.58, 0]} material={midMetal}><capsuleGeometry args={[0.24, 0.86, 10, 24]} /></mesh>
        <mesh position={[0, -1.18, 0]} material={darkMetal}><sphereGeometry args={[0.28, 28, 28]} /></mesh>
      </group>

      <mesh position={[-0.38, -1.17, 0]} material={darkMetal}><capsuleGeometry args={[0.28, 0.88, 10, 24]} /></mesh>
      <mesh position={[0.38, -1.17, 0]} material={darkMetal}><capsuleGeometry args={[0.28, 0.88, 10, 24]} /></mesh>
    </group>
  )
}

function RobotCanvas() {
  return (
    <div className="h-full w-full touch-none">
      <Canvas camera={{ position: [0, 0.15, 5.4], fov: 34 }} dpr={[1, 1.6]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 5, 4]} intensity={4.2} color="#dbeafe" />
        <directionalLight position={[-3, 1, 3]} intensity={2.2} color="#64748b" />
        <pointLight position={[0, -1, 4]} intensity={2.5} color="#2563eb" />
        <Float speed={1.25} rotationIntensity={0.08} floatIntensity={0.18}>
          <Robot />
        </Float>
      </Canvas>
    </div>
  )
}

export function InteractiveRobotInjector() {
  const [host, setHost] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    let mountedHost: HTMLDivElement | null = null
    let hiddenLegacy: HTMLElement | null = null

    const install = () => {
      if (mountedHost) return true
      const candidates = Array.from(document.querySelectorAll('div')) as HTMLDivElement[]
      const card = candidates.find((el) => el.textContent?.includes('Interactive business journey.') && String(el.className).includes('min-h-[520px]'))
      if (!card) return false

      const legacy = Array.from(card.children).find((child) => String((child as HTMLElement).className).includes('-right-10 top-10 h-[430px]')) as HTMLElement | undefined
      if (legacy) {
        hiddenLegacy = legacy
        legacy.style.display = 'none'
      }

      const layer = document.createElement('div')
      layer.setAttribute('data-real-3d-robot', 'true')
      layer.className = 'absolute inset-y-0 right-0 z-[6] w-[66%] sm:w-[62%] pointer-events-auto'
      card.appendChild(layer)
      mountedHost = layer
      setHost(layer)
      return true
    }

    if (!install()) {
      const observer = new MutationObserver(() => {
        if (install()) observer.disconnect()
      })
      observer.observe(document.body, { childList: true, subtree: true })
      return () => observer.disconnect()
    }

    return () => {
      mountedHost?.remove()
      if (hiddenLegacy) hiddenLegacy.style.display = ''
    }
  }, [])

  return host ? createPortal(<RobotCanvas />, host) : null
}
