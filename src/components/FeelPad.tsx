import { useRef } from 'react'
import type { Feel } from '../../shared/types.ts'
import { onAccent } from '../lib/color.ts'
import { FEEL_WORDS, feelAt, feelColour } from '../lib/feel.ts'

/**
 * One tap says how a day felt: left to right is unpleasant to pleasant, bottom to top is calm to energised.
 * Arrow keys move around the pad, so it works without a pointer.
 */
export function FeelPad({ value, onPick }: { value?: Feel; onPick: (f: Feel) => void }) {
  const pad = useRef<HTMLDivElement>(null)
  const focusAt = (x: number, y: number) => (pad.current?.querySelector(`[data-x="${x}"][data-y="${y}"]`) as HTMLElement | null)?.focus()
  const onKey = (e: React.KeyboardEvent, x: number, y: number) => {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    const m = moves[e.key]
    if (!m) return
    e.preventDefault()
    focusAt(Math.max(0, Math.min(4, x + m[0])), Math.max(0, Math.min(4, y + m[1])))
  }
  // Only one place on the pad is in the tab order: the chosen one, or the middle.
  const tabX = value?.x ?? 2
  const tabY = value?.y ?? 2
  return (
    <div className="feel">
      <span className="feel-axis ax-top" aria-hidden="true">energised</span>
      <span className="feel-axis ax-left" aria-hidden="true">unpleasant</span>
      <div className="feel-pad" ref={pad} role="radiogroup" aria-label="How did today feel? Left is unpleasant, right is pleasant, up is energised, down is calm.">
        {FEEL_WORDS.map((row, r) => row.map((word, x) => {
          const y = 4 - r
          const on = value?.x === x && value?.y === y
          const c = feelColour({ x, y })
          return (
            <button key={word} type="button" role="radio" aria-checked={on} data-x={x} data-y={y} tabIndex={x === tabX && y === tabY ? 0 : -1}
              style={{ '--c': c, '--on-c': onAccent(c) } as React.CSSProperties}
              onClick={() => onPick(feelAt(x, y))} onKeyDown={(e) => onKey(e, x, y)}>
              {word}
            </button>
          )
        }))}
      </div>
      <span className="feel-axis ax-right" aria-hidden="true">pleasant</span>
      <span className="feel-axis ax-bottom" aria-hidden="true">calm</span>
    </div>
  )
}
