'use client'

import { useEffect, type ReactNode, type SelectHTMLAttributes } from 'react'

/**
 * Shared admin building blocks. One spacing scale, one alignment edge,
 * rectangular buttons with a modest radius, 44px minimum touch targets,
 * and the existing brand colours (terracotta / beige / charcoal / offwhite).
 * No emoji icons anywhere in the admin.
 */

export const btnPrimary =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-none bg-terracotta px-5 text-sm font-bold text-white transition-colors hover:bg-terracotta/90 disabled:cursor-not-allowed disabled:opacity-50'
export const btnSecondary =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-none border border-[#1e3777] bg-transparent px-5 text-sm font-semibold text-[#1e3777] transition-colors hover:bg-[#f7f1e6] disabled:cursor-not-allowed disabled:opacity-50'
export const btnQuiet =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-none px-3 text-sm font-semibold text-[#5a6478] transition-colors hover:bg-[#f7f1e6] hover:text-[#1e3777] disabled:cursor-not-allowed disabled:opacity-50'
export const btnDangerQuiet =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-none border border-red-300 bg-white px-5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50'

export const inputCls =
  'min-h-[44px] w-full rounded-none border border-[#e3d9c6] bg-white px-3 text-sm text-[#1e3777] placeholder:text-[#8a93a5] focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25'
export const textareaCls = `${inputCls} py-3 leading-relaxed`
export const labelCls = 'mb-1.5 block text-sm font-semibold text-[#1e3777]'
export const hintCls = 'mt-1.5 text-xs leading-relaxed text-[#5a6478]'
export const cardCls = 'rounded-none border border-[#e3d9c6] bg-[#ffffff]'

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
      {hint ? <p className={hintCls}>{hint}</p> : null}
    </div>
  )
}

/** Select with the chevron inset inside the field, clear of the text. */
export function AdminSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = '', children, ...rest } = props
  return (
    <div className="relative">
      <select
        {...rest}
        className={`${inputCls} appearance-none pr-11 ${className}`}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-serif text-2xl font-bold text-[#1e3777]">{title}</h2>
        {subtitle ? <p className="mt-1 text-sm text-[#5a6478]">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-none border border-dashed border-[#e3d9c6] bg-[#ffffff] px-4 py-12 text-center text-sm text-[#5a6478]">
      {children}
    </div>
  )
}

const badgeTones: Record<string, string> = {
  green: 'bg-green-100 text-green-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  blue: 'bg-blue-100 text-blue-800',
  purple: 'bg-purple-100 text-purple-800',
  neutral: 'bg-beige text-charcoal/70',
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof badgeTones
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center rounded-none px-2 py-1 text-xs font-bold uppercase tracking-wide ${badgeTones[tone]}`}
    >
      {children}
    </span>
  )
}

/**
 * One sheet system for every admin dialog: bottom sheet on phones, centred
 * dialog on larger screens, dimmed overlay, close button, Esc and backdrop
 * close. Content scrolls inside the sheet.
 */
export function Modal({
  title,
  subtitle,
  onClose,
  wide = false,
  busy = false,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  wide?: boolean
  /** While true (saving/importing/uploading) the dialog cannot be closed,
      so an in-flight operation never finishes invisibly. */
  busy?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={busy ? undefined : onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full flex-col rounded-none bg-[#ffffff] shadow-xl sm:rounded-none ${
          wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e3d9c6] px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h3 className="font-serif text-xl font-bold text-[#1e3777]">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-sm text-[#5a6478]">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-none text-[#5a6478] transition-colors hover:bg-[#f7f1e6] hover:text-[#1e3777]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">{children}</div>
      </div>
    </div>
  )
}

export function formatNaira(value: number): string {
  return `₦${Math.round(value).toLocaleString('en-NG')}`
}

/** Effective selling price: the sale price only counts when it is a real discount. */
export function effectivePrice(book: { price: number; salePrice?: number }): number {
  return book.salePrice != null && book.salePrice > 0 && book.salePrice < book.price
    ? book.salePrice
    : book.price
}
