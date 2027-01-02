"use client"

import { useState } from "react"

/**
 * The value from the server, or the one just saved until the page receives
 * it: without this the old value would flash back after every save.
 */
export function useSavedValue<T>(serverValue: T) {
  const [justSaved, setJustSaved] = useState<{ value: T; replaced: string } | null>(null)
  const current = JSON.stringify(serverValue)

  return {
    saved: justSaved && justSaved.replaced === current ? justSaved.value : serverValue,
    markSaved: (value: T) => setJustSaved({ value, replaced: current }),
  }
}
