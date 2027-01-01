import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Portrait } from '../Portrait'
import { useLanguage } from '../i18n'
import type { Look } from '../people'
import { Figure } from './Figure'

const place = { path: [{ x: 0, z: 0 }], yaw: 0, seated: false }

export default function Preview({ appearance }: { appearance: Look }) {
  const { t } = useLanguage()
  const [supported] = useState(() => {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!context
  })
  const [rotation, setRotation] = useState(0)
  if (!supported) return <Portrait appearance={appearance} />
  return (
    <>
      <Canvas
        aria-label={t.preview}
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ position: [1.5, 2.55, 8.5], fov: 23 }}
      >
        <OrbitControls
          target={[0, 1.5, 0]}
          enablePan={false}
          enableZoom={false}
          enableDamping={false}
          minPolarAngle={1.1}
          maxPolarAngle={1.8}
        />
        <hemisphereLight args={['#fff9f3', '#ffdece', 1.4]} />
        <directionalLight intensity={2.04} position={[-4, 6.2, 4]} color="#fff0d9" />
        <directionalLight intensity={0.88} position={[4, 3.6, 4]} color="#c2ddff" />
        <directionalLight intensity={2.38} position={[1, 4, -3]} color="#ffe4bd" />
        <group rotation={[0, (rotation * Math.PI) / 180, 0]}>
          <Figure
            appearance={appearance}
            index={0}
            state={{ kind: 'working' }}
            reduced
            preview
            home={place}
            place={place}
            onClick={() => {}}
          />
        </group>
      </Canvas>
      <input
        type="range"
        aria-label={t.rotatePreview}
        min="-180"
        max="180"
        step="5"
        value={rotation}
        onChange={(e) => setRotation(e.target.valueAsNumber)}
      />
    </>
  )
}
