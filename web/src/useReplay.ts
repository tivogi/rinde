import { useCallback, useEffect, useRef } from 'react'

const STEP = 105
const START = 500
/** As the page was opened: the address is rewritten as soon as the reader chooses something. */
const OPENED = { search: location.search, hash: location.hash }
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const

/**
 * On arrival the months go by once, so the growth explains itself. Any input ends it at the last month.
 * It does not run with reduced motion, nor if the address already asks for something.
 */
export function useReplay(from: number, last: number, onMonth: (month: number) => void) {
  const timer = useRef(0)
  const report = useRef(onMonth)
  useEffect(() => {
    report.current = onMonth
  })

  const stop = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = 0
  }, [])

  const start = useCallback(() => {
    stop()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return report.current(last)
    let month = from
    report.current(month)
    const next = () => {
      month++
      report.current(month)
      timer.current = month < last ? window.setTimeout(next, STEP) : 0
    }
    timer.current = window.setTimeout(next, START)
  }, [from, last, stop])

  const first = useRef(true)
  useEffect(() => {
    if (!first.current) return
    first.current = false
    const q = new URLSearchParams(OPENED.search)
    if (['m', 'b', 'from', 'still'].some((k) => q.has(k)) || OPENED.hash) return
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start()
  }, [start])

  useEffect(() => {
    const interrupt = () => {
      if (!timer.current) return
      stop()
      report.current(last)
    }
    for (const name of INPUTS) addEventListener(name, interrupt, { passive: true, capture: true })
    return () => {
      for (const name of INPUTS) removeEventListener(name, interrupt, { capture: true })
    }
  }, [last, stop])

  return { start, stop }
}
