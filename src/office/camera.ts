import { useEffect, useState } from 'react'
import { z } from 'zod'
import { t } from '../nl'

const key = 'space-office-camera'
const vector = z.tuple([z.number(), z.number(), z.number()])
const view = z.strictObject({ position: vector, target: vector, scale: z.number().positive() })
export type CameraView = z.infer<typeof view>

function readView() {
  try {
    const stored = sessionStorage.getItem(key)
    if (stored) return view.parse(JSON.parse(stored))
  } catch {
    console.warn(t.cameraStorage)
  }
}

export function useOfficeCamera() {
  // Survive canvas disposal without rerendering React or writing storage on every frame.
  const [overview] = useState(() => ({ current: readView() }))
  useEffect(() => {
    function save() {
      try {
        if (overview.current) sessionStorage.setItem(key, JSON.stringify(overview.current))
        else sessionStorage.removeItem(key)
      } catch {
        console.warn(t.cameraStorage)
      }
    }
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [overview])
  return overview
}
