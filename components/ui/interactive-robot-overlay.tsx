'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

type RobotRefs = {
  root: THREE.Group | null
  head: THREE.Group | null
  leftArm: THREE.Group | null
  rightArm: THREE.Group | null
}

function Robot() {
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)

  useFrame((state, delta) => {
    const px = THREE.MathUtils.clamp(state.pointer.x, -1, 1)
    const py = THREE.MathUtils.clamp(state.pointer.y, -1, 1)
    const t = state.clock.elapsedTime

    if (root.current) {
      root.current.rotation.y = THREE.MathUtils.damp(root.current.rotation.y, px * 0.24, 5, delta)
      root.current.rotation.x = THREE.MathUtils.damp(root.current.rotation.x, -py * 0.07, 5, delta)
      root.current.position.y = Math.sin(t * 1.25) * 0.045 - 0.1
    }

    if (head.current) {
      head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, px * 0.55, 7, delta)
      head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, -py * 0.32, 7, delta)
    }

    if (leftArm.current) {
      leftArm.current.rotation.z = THREE.MathUtils.damp(leftArm.current.rotation.z, 0.33 + py * 0.12 + Math.sin(t * 1.5) * 0.035, 5, delta)
      leftArm.current.rotation.x = THREE.MathUtils.damp(leftArm.current.rotation.x, -0.12 - px * 0.08, 5, delta)
    }

    if (rightArm.current) {
      rightArm.current.rotation.z = THREE.MathUtils.damp(rightArm.current.rotation.z, -0.33 - py * 0.12 - Math.sin(t * 1.5) * 0.035, 5, delta)
      rightArm.current.rotation.x = THREE.MathUtils.damp(rightArm.current.rotation.x, -0.12 + px * 0.08, 5, delta)
    }
  })

  const metal = { color: '#11151b', metalness: 0.92, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.16 }
  const darkMetal = { color: '#050608', metalness: 0.98, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.1 }

  return (
    <group ref={root} position={[0.45, -0.05, 0]} scale={0.92}>
      <group ref={head} position={[0, 1.38, 0]}>
        <mesh scale={[1.02, 0.84, 0.72]}>
          <sphereGeometry args={[0.68, 48, 48]} />
          <meshPhysicalMaterial {...metal} />
        </mesh>
        <mesh position={[0, -0.03, 0.49]} scale={[0.78, 0.52, 0.16]}>
          <sphereGeometry args={[0.55, 40, 40]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
        <mesh position={[-0.19, 0.02, 0.61]}>
          <sphereGeometry args={[0.045, 24, 24]} />
          <meshStandardMaterial color="#9fd4ff" emissive="#4aa8ff" emissiveIntensity={4.2} toneMapped={false} />
        </mesh>
        <mesh position={[0.19, 0.02, 0.61]}>
          <sphereGeometry args={[0.045, 24, 24]} />
          <meshStandardMaterial color="#9fd4ff" emissive="#4aa8ff" emissiveIntensity={4.2} toneMapped={false} />
        </mesh>
        <mesh position={[0, -0.53, 0]} scale={[0.35, 0.14, 0.35]}>
          <cylinderGeometry args={[0.34, 0.42, 0.45, 32]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
      </group>

      <mesh position={[0, 0.28, 0]} scale={[1.18, 1.15, 0.72]}>
        <sphereGeometry args={[0.82, 48, 48]} />
        <meshPhysicalMaterial {...metal} />
      </mesh>
      <mesh position={[0, 0.28, 0.56]} scale={[0.64, 0.62, 0.09]}>
        <sphereGeometry args={[0.72, 36, 36]} />
        <meshPhysicalMaterial color="#090b0f" metalness={0.95} roughness={0.18} clearcoat={1} />
      </mesh>

      <group ref={leftArm} position={[-0.88, 0.6, 0]} rotation={[0, 0, 0.36]}>
        <mesh position={[0, -0.52, 0]}>
          <capsuleGeometry args={[0.24, 0.78, 14, 28]} />
          <meshPhysicalMaterial {...metal} />
        </mesh>
        <mesh position={[-0.03, -1.08, 0]} scale={0.92}>
          <sphereGeometry args={[0.26, 28, 28]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
      </group>

      <group ref={rightArm} position={[0.88, 0.6, 0]} rotation={[0, 0, -0.36]}>
        <mesh position={[0, -0.52, 0]}>
          <capsuleGeometry args={[0.24, 0.78, 14, 28]} />
          <meshPhysicalMaterial {...metal} />
        </mesh>
        <mesh position={[0.03, -1.08, 0]} scale={0.92}>
          <sphereGeometry args={[0.26, 28, 28]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
      </group>

      <group position={[-0.38, -1.05, 0]}>
        <mesh position={[0, -0.55, 0]}>
          <capsuleGeometry args={[0.27, 0.82, 14, 28]} />
          <meshPhysicalMaterial {...metal} />
        </mesh>
        <mesh position={[0, -1.08, 0.13]} scale={[1, 0.7, 1.35]}>
          <sphereGeometry args={[0.3, 28, 28]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
      </group>
      <group position={[0.38, -1.05, 0]}>
        <mesh position={[0, -0.55, 0]}>
          <capsuleGeometry args={[0.27, 0.82, 14, 28]} />
          <meshPhysicalMaterial {...metal} />
        </mesh>
        <mesh position={[0, -1.08, 0.13]} scale={[1, 0.7, 1.35]}>
          <sphereGeometry args={[0.3, 28, 28]} />
          <meshPhysicalMaterial {...darkMetal} />
        </mesh>
      </group>
    </group>
  )
}

function RobotCanvas() {
  return (
    <div className="pointer-events-auto absolute bottom-0 right-0 top-0 z-[15] w-[62%] touch-none sm:w-[58%]">
      <Canvas
        dpr={[1, 1.7]}
        camera={{ position: [0, 0.25, 5.2], fov: 37 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0)
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
        }}
      >
        <ambientLight intensity={0.5} />
        <directionalLight position={[3.5, 5, 5]} intensity={4.2} color="#d9eeff" />
        <directionalLight position={[-4, 1, 2]} intensity={2.2} color="#5b8cff" />
        <pointLight position={[0.8, 2.2, 2.8]} intensity={9} distance={7} color="#ffffff" />
        <pointLight position={[-1.8, -0.6, 2]} intensity={5} distance={5} color="#335dff" />
        <Robot />
      </Canvas>
      <div className="pointer-events-none absolute bottom-4 right-4 rounded-full border border-white/10 bg-black/45 px-3 py-1.5 text-[10px] font-semibold text-slate-300 backdrop-blur-xl">
        Move / touch to interact
      </div>
    </div>
  )
}

export function InteractiveRobotOverlay() {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const hiddenLegacy = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let cancelled = false

    const findTarget = () => {
      const heading = Array.from(document.querySelectorAll('h2')).find((node) =>
        node.textContent?.replace(/\s+/g, ' ').includes('Interactive business journey.'),
      ) as HTMLElement | undefined

      const card = heading?.parentElement?.parentElement as HTMLElement | null
      if (!card || cancelled) return false

      card.style.position = 'relative'
      const children = Array.from(card.children) as HTMLElement[]
      const legacyRobot = children.find((child) => child.className.includes('h-[430px]') || child.className.includes('w-[310px]'))
      if (legacyRobot) {
        legacyRobot.style.opacity = '0'
        legacyRobot.style.pointerEvents = 'none'
        hiddenLegacy.current = legacyRobot
      }
      setTarget(card)
      return true
    }

    if (!findTarget()) {
      const observer = new MutationObserver(() => {
        if (findTarget()) observer.disconnect()
      })
      observer.observe(document.body, { childList: true, subtree: true })
      return () => {
        cancelled = true
        observer.disconnect()
        if (hiddenLegacy.current) hiddenLegacy.current.style.opacity = ''
      }
    }

    return () => {
      cancelled = true
      if (hiddenLegacy.current) hiddenLegacy.current.style.opacity = ''
    }
  }, [])

  if (!target) return null
  return createPortal(<RobotCanvas />, target)
}
