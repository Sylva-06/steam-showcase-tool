import { useLayoutEffect, useRef } from 'react'

type TrackPosition = { x: number; y: number; width: number; height: number }

/** One persistent highlight moves between the selected controls. */
export function SelectionTrack({ value, kind = 'pill', underlineWidth, selector = 'button[aria-pressed="true"]' }: {
  value: string | boolean | number
  kind?: 'pill' | 'underline' | 'outline'
  underlineWidth?: number
  selector?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const updateSelection = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    const track = ref.current
    const parent = track?.parentElement
    if (!track || !parent) return
    const rail = kind === 'underline'
    const fixedRail = rail && underlineWidth !== undefined
    const positions = new WeakMap<HTMLElement, TrackPosition>()
    let readyFrame = 0

    function measure(button: HTMLElement): TrackPosition | undefined {
      const rect = button.getBoundingClientRect()
      const container = parent!.getBoundingClientRect()
      const width = button.offsetWidth
      const height = button.offsetHeight
      if (!width || !height) return
      const lineWidth = fixedRail ? Math.min(underlineWidth, width) : width
      // Use layout sizes even when a centered press scale is in progress.
      return {
        x: rect.left + (rect.width - width) / 2 - container.left + parent!.scrollLeft - parent!.clientLeft + (width - lineWidth) / 2,
        y: rail ? parent!.clientHeight - 2
          : rect.top + (rect.height - height) / 2 - container.top + parent!.scrollTop - parent!.clientTop,
        width: lineWidth,
        height,
      }
    }

    function move() {
      const button = parent!.querySelector<HTMLElement>(selector)
      const position = button && (positions.get(button) ?? measure(button))
      if (!position) {
        track!.style.opacity = '0'
        return
      }
      const { x, y, width, height } = position
      track!.style.transform = `translate3d(${x}px,${y}px,0)${rail && !fixedRail ? ` scaleX(${width})` : ''}`
      track!.style.width = rail && !fixedRail ? '1px' : `${width}px`
      track!.style.height = rail ? '2px' : `${height}px`
      track!.style.opacity = '1'
      if (!track!.dataset.ready && !readyFrame) {
        readyFrame = requestAnimationFrame(() => { track!.dataset.ready = 'true' })
      }
    }

    function refresh() {
      if (rail) {
        // A tab switch only moves the underline. Measure again when the controls resize.
        for (const button of parent!.querySelectorAll('button')) {
          const position = measure(button)
          if (position) positions.set(button, position)
          else positions.delete(button)
        }
      }
      move()
    }

    updateSelection.current = move
    refresh()
    const observer = new ResizeObserver(refresh)
    observer.observe(parent)
    parent.querySelectorAll('button').forEach(button => observer.observe(button))
    parent.addEventListener('scroll', refresh, { passive: true })
    return () => {
      updateSelection.current = null
      observer.disconnect()
      parent.removeEventListener('scroll', refresh)
      cancelAnimationFrame(readyFrame)
    }
  }, [kind, selector, underlineWidth])

  useLayoutEffect(() => { updateSelection.current?.() }, [value])
  return <span ref={ref} className={`selection-track selection-track-${kind}`} aria-hidden="true" />
}
