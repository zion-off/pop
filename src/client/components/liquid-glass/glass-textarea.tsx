import { Textarea } from '@ui-sdk/react/textarea'
import { useMemo, type ComponentProps } from 'react'

import { FIELD_FALLBACK, FIELD_OPTICS } from './glass-input'
import { GlassLayer, type GlassMaterial, type GlassOptics } from './glass-layer'

// GlassInput's multi-line sibling: UI SDK's Textarea in the same glass, so the two side by side
// are one material. The glass takes the host's corners (rounded-[24px] unless you bring a
// `rounded-*` class) and follows the host as the text grows it.
//
//   <GlassTextarea autoResize submitShortcut="mod+enter" />
//   <GlassTextarea material="tinted" className="bg-surface-subtle" />

export type GlassTextareaProps = {
  /** Glass look. Default `clear`: frosts and bends what is behind. `tinted` takes the field's own `bg-*` class. */
  material?: GlassMaterial
  /** Clear glass: how much tint covers the backdrop (0–1, default 0.74, as GlassInput's). */
  tint?: number
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3.5, as GlassInput's). */
  blur?: number
  /** Fine-tuning of the glass (see GlassOptics). */
  optics?: GlassOptics
  /** On the glass: its width (`w-full` by default), corners and, for tinted glass, its `bg-*`. */
  className?: string
  /** On the native textarea inside: its height bounds (`min-h-*`, `max-h-*`) among others. */
  textareaClassName?: string
} & Omit<ComponentProps<typeof Textarea>, 'className' | 'render'>

export function GlassTextarea({
  material = 'clear',
  tint = 0.74,
  blur = 3.5,
  optics,
  className = '',
  textareaClassName = '',
  ...rest
}: GlassTextareaProps) {
  const glass = useMemo<GlassOptics>(() => ({ ...FIELD_OPTICS, ...optics, dark: { ...FIELD_OPTICS.dark, ...optics?.dark } }), [optics])
  const width = /(^|\s)!?(w-|max-w-full)/.test(className) ? '' : 'w-full'
  const corners = /(^|\s)!?rounded/.test(className) ? '' : 'rounded-[24px]'
  return (
    // The textarea fills the host and carries the padding, so a press anywhere on the glass lands in it.
    <div
      data-glass-host=""
      className={`relative flex has-[textarea:disabled]:cursor-not-allowed has-[textarea:disabled]:opacity-40 ${width} ${corners} ${FIELD_FALLBACK[material]} ${className}`}
    >
      {/* The glass layer must be the host's first child. Still under the pointer, as a field is. */}
      <GlassLayer material={material} tint={tint} blur={blur} swell={false} optics={glass} />
      <Textarea
        className={`min-h-24 w-full resize-none bg-transparent px-[18px] py-3 text-[16px] font-medium outline-none placeholder:font-normal placeholder:text-current/50 disabled:cursor-not-allowed ${textareaClassName}`}
        {...rest}
      />
    </div>
  )
}

export default GlassTextarea
