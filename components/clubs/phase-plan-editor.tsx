"use client"

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { useRouter } from "next/navigation"
import { Check, GripVertical, Lock, Plus, X } from "lucide-react"

import { useSavedValue } from "@/components/clubs/use-saved-value"
import { savePhasePlan } from "@/app/actions/club-settings"
import {
  addPhase,
  canRemovePhase,
  getAvailablePhases,
  getLockedCount,
  movePhase,
  PHASES,
  removePhase,
  type PlanPhase,
} from "@/lib/season/phase-plan.mjs"
import type { SeasonStatus } from "@/lib/types/club"
import { cn } from "@/lib/utils"

interface DragState {
  index: number
  startY: number
  offset: number
  /** Distance between two rows, measured: it depends on the font size. */
  step: number
}

interface PhasePlanEditorProps {
  clubId: string
  savedPlan: PlanPhase[]
  /** Current phase of the open season, null between seasons. */
  status: SeasonStatus | null
}

export function PhasePlanEditor({ clubId, savedPlan: serverPlan, status }: PhasePlanEditorProps) {
  const router = useRouter()
  const { saved: savedPlan, markSaved } = useSavedValue(serverPlan)
  const [draft, setDraft] = useState<PlanPhase[] | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const handles = useRef<Partial<Record<PlanPhase, HTMLButtonElement | null>>>({})

  const lockedCount = getLockedCount(savedPlan, status)
  const currentIndex = status ? savedPlan.indexOf(status as PlanPhase) : -1
  // The season can move on while the owner edits: a draft that contradicts
  // the phases already started is dropped.
  const plan =
    draft && savedPlan.slice(0, lockedCount).every((phase, index) => draft[index] === phase)
      ? draft
      : savedPlan
  const isDirty = plan.join() !== savedPlan.join()
  const available = getAvailablePhases(plan)

  // The rows stay where they are in the page until the drop: they only shift
  // visually, and the distance dragged gives the new position.
  const dropIndex = drag
    ? Math.min(
        Math.max(drag.index + Math.round(drag.offset / drag.step), lockedCount),
        plan.length - 1
      )
    : -1

  function change(next: PlanPhase[]) {
    setDraft(next)
    setError(null)
    setIsSaved(false)
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0 || drag) return
    // A movable row always has the two fixed ones above it.
    const row = event.currentTarget.closest("li")
    const previous = row?.previousElementSibling
    if (!row || !(previous instanceof HTMLElement)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({
      index,
      startY: event.clientY,
      offset: 0,
      step: row.offsetTop - previous.offsetTop,
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return
    const highest = (lockedCount - drag.index) * drag.step
    const lowest = (plan.length - 1 - drag.index) * drag.step
    const offset = Math.min(Math.max(event.clientY - drag.startY, highest), lowest)
    setDrag({ ...drag, offset })
  }

  function handlePointerUp() {
    if (!drag) return
    if (dropIndex !== drag.index) change(movePhase(plan, drag.index, dropIndex, lockedCount))
    setDrag(null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
    if (step === 0) return
    event.preventDefault()
    const phase = plan[index]
    change(movePhase(plan, index, index + step, lockedCount))
    // The row moves in the page, which drops the focus.
    requestAnimationFrame(() => handles.current[phase]?.focus())
  }

  function rowOffset(index: number) {
    if (!drag) return 0
    if (index === drag.index) return drag.offset
    if (index > drag.index && index <= dropIndex) return -drag.step
    if (index < drag.index && index >= dropIndex) return drag.step
    return 0
  }

  async function save() {
    setError(null)
    setIsSaving(true)
    try {
      const result = await savePhasePlan(clubId, plan)
      if (!result.ok) {
        setError(result.error)
      } else {
        markSaved(plan)
        setDraft(null)
        setIsSaved(true)
      }
      router.refresh()
    } catch {
      setError("Unable to save the phases.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="rounded-2xl border border-pink-500/15 bg-white/[0.04] p-5 backdrop-blur-xl">
      <h2 className="text-lg font-semibold text-white">Season phases</h2>
      <p className="mt-1 text-sm text-white/50">
        Drag to change the order. The first two choose the anime, so they stay
        in place.
      </p>

      <ol className="mt-5 flex flex-col gap-2">
        {plan.map((phase, index) => {
          const isLocked = index < lockedCount
          const isDragged = drag?.index === index
          return (
            <li
              key={phase}
              style={{ transform: `translateY(${rowOffset(index)}px)` }}
              className={cn(
                "relative flex h-16 items-center gap-3",
                isDragged ? "z-10" : drag && "transition-transform duration-200"
              )}
            >
              {/* Stop on the route, joined to the next by dots. */}
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                  index === currentIndex
                    ? "border-pink-400 bg-pink-500 text-white"
                    : index < currentIndex
                      ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
                      : "border-white/25 text-white/60"
                )}
              >
                {index < currentIndex ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                aria-hidden="true"
                className="absolute left-[0.8125rem] top-[3.125rem] h-7 border-l-2 border-dotted border-white/20"
              />

              <div
                className={cn(
                  "flex h-full min-w-0 flex-1 items-center gap-2 rounded-xl border pl-4 pr-2",
                  isDragged
                    ? "border-pink-400/60 bg-[#1b1526] shadow-xl shadow-black/40"
                    : "border-white/10 bg-white/[0.03]"
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-white">
                    {PHASES[phase].title}
                    {index === currentIndex ? (
                      <span className="ml-2 text-xs font-medium text-pink-300">Now</span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-white/50">{PHASES[phase].body}</p>
                </div>

                {isLocked ? (
                  <span
                    title="This phase cannot be moved"
                    className="flex h-10 w-10 items-center justify-center text-white/30"
                  >
                    <Lock className="h-4 w-4" />
                    <span className="sr-only">Cannot be moved</span>
                  </span>
                ) : (
                  <>
                    {canRemovePhase(plan, index, lockedCount) ? (
                      <button
                        type="button"
                        aria-label={`Remove ${PHASES[phase].title}`}
                        onClick={() => change(removePhase(plan, index, lockedCount))}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      ref={(element) => {
                        handles.current[phase] = element
                      }}
                      aria-label={`Move ${PHASES[phase].title}: drag, or use the up and down arrow keys`}
                      onPointerDown={(event) => handlePointerDown(event, index)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(event) => handleKeyDown(event, index)}
                      className={cn(
                        "flex h-10 w-10 touch-none items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white",
                        isDragged ? "cursor-grabbing" : "cursor-grab"
                      )}
                    >
                      <GripVertical className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <div className="mt-2 pl-10">
        {isAdding && available.length > 0 ? (
          <div className="rounded-xl border-2 border-dashed border-pink-400/40 p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-white">Choose a phase</p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsAdding(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {available.map((phase) => (
                <button
                  key={phase}
                  type="button"
                  onClick={() => {
                    change(addPhase(plan, phase))
                    setIsAdding(false)
                  }}
                  className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-left hover:border-pink-400/40"
                >
                  <span className="block text-sm font-semibold text-white">{PHASES[phase].title}</span>
                  <span className="block text-xs text-white/50">{PHASES[phase].body}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={available.length === 0}
            onClick={() => setIsAdding(true)}
            className="flex h-16 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/20 text-sm font-medium text-white/60 transition-colors enabled:hover:border-pink-400/50 enabled:hover:text-pink-300 disabled:text-white/35"
          >
            {available.length > 0 ? (
              <>
                <Plus className="h-5 w-5" /> Add a phase
              </>
            ) : (
              "Every phase is in use"
            )}
          </button>
        )}
      </div>

      {isDirty ? (
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={save}
            disabled={isSaving}
            className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-500 p-3 text-base font-semibold text-white disabled:opacity-60"
          >
            {isSaving ? "Saving..." : "Save phases"}
          </button>
          <button
            type="button"
            onClick={() => change(savedPlan)}
            disabled={isSaving}
            className="rounded-xl border border-white/15 px-5 text-base font-medium text-white/70 disabled:opacity-60"
          >
            Undo
          </button>
        </div>
      ) : isSaved ? (
        <p role="status" className="mt-4 text-sm text-emerald-300">Phases saved.</p>
      ) : null}
      {error ? <p role="alert" className="mt-3 text-sm text-red-400">{error}</p> : null}
    </section>
  )
}
