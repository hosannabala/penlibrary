'use client'

import { useMemo, useRef, useState } from 'react'
import type { Book, Category } from '@/lib/types'
import {
  AdminSelect,
  Field,
  Modal,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  effectivePrice,
  formatNaira,
  hintCls,
  inputCls,
  textareaCls,
} from './ui'

type LookupResult = {
  title: string
  author: string
  description?: string
  coverUrl?: string
  category?: string
  isbn?: string
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function MarginLine({ label, margin, base }: { label: string; margin: number; base: number }) {
  const pct = base > 0 ? Math.round((margin / base) * 100) : 0
  const negative = margin < 0
  return (
    <p className={`text-sm ${negative ? 'font-semibold text-red-700' : 'text-[#5a6478]'}`}>
      {label}:{' '}
      <span className="font-bold">
        {negative ? '-' : ''}
        {formatNaira(Math.abs(margin))}
      </span>{' '}
      per book ({pct}%)
      {negative ? '. You would lose money on every sale at this price.' : ''}
    </p>
  )
}

export default function BookForm({
  initial,
  editing,
  categories,
  existingBooks,
  onClose,
  onSave,
  onUpdateExisting,
  onLoadExisting,
  onAddCategory,
  notify,
}: {
  initial: Partial<Book>
  editing: Book | null
  categories: Category[]
  existingBooks: Book[]
  onClose: () => void
  onSave: (book: Omit<Book, 'id'>) => Promise<boolean>
  onUpdateExisting: (existing: Book, fields: Partial<Book>) => Promise<boolean>
  onLoadExisting: (book: Book) => void
  onAddCategory: (name: string) => Promise<boolean>
  notify: (type: 'success' | 'error', message: string) => void
}) {
  const [form, setForm] = useState<Partial<Book>>({
    title: '',
    author: '',
    price: 0,
    costPrice: 0,
    category: '',
    stock: 1,
    coverUrl: '',
    description: '',
    featured: false,
    preOrder: false,
    bestSeller: false,
    isbn: '',
    status: 'published',
    ...initial,
  })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [formError, setFormError] = useState('')

  // Quick Add lookup
  const [lookupQuery, setLookupQuery] = useState('')
  const [lookupResults, setLookupResults] = useState<LookupResult[] | null>(null)
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupMessage, setLookupMessage] = useState('')

  // Inline new category
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [categoryBusy, setCategoryBusy] = useState(false)

  const coverInputRef = useRef<HTMLInputElement>(null)

  const set = (patch: Partial<Book>) => setForm(prev => ({ ...prev, ...patch }))

  // Duplicate: same title + author (or same ISBN) as a different book.
  const duplicate = useMemo(() => {
    const title = normalize(form.title ?? '')
    const author = normalize(form.author ?? '')
    const isbn = (form.isbn ?? '').replace(/[-\s]/g, '').toUpperCase()
    if (!title && !isbn) return null
    return (
      existingBooks.find(book => {
        if (editing && book.id === editing.id) return false
        const sameTitleAuthor =
          title && author && normalize(book.title) === title && normalize(book.author) === author
        const sameIsbn =
          isbn.length >= 10 &&
          (book.isbn ?? '').replace(/[-\s]/g, '').toUpperCase() === isbn
        return sameTitleAuthor || sameIsbn
      }) ?? null
    )
  }, [form.title, form.author, form.isbn, existingBooks, editing])

  const price = Number(form.price) || 0
  const cost = Number(form.costPrice) || 0
  const sale = form.salePrice != null && form.salePrice > 0 ? Number(form.salePrice) : undefined
  const saleIsRealDiscount = sale != null && sale < price
  const effective = effectivePrice({ price, salePrice: sale })

  async function runLookup() {
    const q = lookupQuery.trim()
    if (q.length < 3) {
      setLookupMessage('Type at least 3 characters of the title, or the full ISBN.')
      setLookupResults(null)
      return
    }
    setLookupBusy(true)
    setLookupMessage('')
    try {
      const res = await fetch(`/api/book-lookup?q=${encodeURIComponent(q)}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Book lookup failed.')
      const results: LookupResult[] = Array.isArray(data.results) ? data.results : []
      setLookupResults(results)
      if (results.length === 0) {
        setLookupMessage(
          'No match found for that search. Check the spelling or ISBN, or fill the form in by hand below.'
        )
      }
    } catch (error: any) {
      setLookupResults(null)
      setLookupMessage(
        error?.message || 'Book lookup is unavailable right now. You can still fill the form in by hand.'
      )
    } finally {
      setLookupBusy(false)
    }
  }

  function applyLookupResult(result: LookupResult) {
    const matchedCategory = result.category
      ? categories.find(c => normalize(c.name) === normalize(result.category ?? ''))?.name
      : undefined
    set({
      title: result.title,
      author: result.author || form.author,
      description: result.description ?? form.description,
      coverUrl: result.coverUrl ?? form.coverUrl,
      category: matchedCategory ?? result.category ?? form.category,
      isbn: result.isbn ?? form.isbn,
    })
    setLookupResults(null)
    setLookupMessage('Details filled in below. Check the price, stock and category, then publish or save as a draft.')
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Cover upload failed.')
      set({ coverUrl: data.url })
      notify('success', 'Cover photo uploaded.')
    } catch (error: any) {
      notify('error', error?.message || 'Failed to upload the cover photo.')
    } finally {
      setUploading(false)
    }
  }

  async function handleAddCategory() {
    const name = newCategoryName.trim()
    if (!name) return
    setCategoryBusy(true)
    try {
      const ok = await onAddCategory(name)
      if (ok) {
        set({ category: name })
        setNewCategoryName('')
        setAddingCategory(false)
      }
    } finally {
      setCategoryBusy(false)
    }
  }

  function validate(status: 'draft' | 'published'): string {
    if (!form.title?.trim()) return 'Give the book a title before saving.'
    if (!form.author?.trim()) return 'Add the author before saving.'
    if (status === 'published' && price <= 0) {
      return 'Set a selling price above ₦0 before publishing. You can save it as a draft for now.'
    }
    if ((form.stock ?? 0) < 0) return 'Stock cannot be below zero.'
    return ''
  }

  async function handleSave(status: 'draft' | 'published') {
    const error = validate(status)
    if (error) {
      setFormError(error)
      return
    }
    if (duplicate) {
      setFormError('This book already exists. Use one of the choices in the warning above.')
      return
    }
    setFormError('')
    setSaving(true)
    try {
      await onSave({
        title: form.title!.trim(),
        author: form.author!.trim(),
        price,
        salePrice: sale,
        costPrice: cost || undefined,
        category: form.category?.trim() ?? '',
        coverUrl: form.coverUrl?.trim() || undefined,
        description: form.description?.trim() || undefined,
        featured: !!form.featured,
        stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
        preOrder: !!form.preOrder,
        bestSeller: !!form.bestSeller,
        isbn: form.isbn?.trim() || undefined,
        status,
      })
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdateExisting() {
    if (!duplicate) return
    if (price <= 0) {
      setFormError('Set the new selling price above ₦0, then update the existing book.')
      return
    }
    setFormError('')
    setSaving(true)
    try {
      await onUpdateExisting(duplicate, {
        price,
        salePrice: sale ?? null as unknown as number,
        costPrice: cost || undefined,
        stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
      })
    } finally {
      setSaving(false)
    }
  }

  const categoryIsNew =
    !!form.category?.trim() &&
    !categories.some(c => normalize(c.name) === normalize(form.category ?? ''))

  return (
    <Modal
      title={editing ? 'Edit book' : 'Add a book'}
      subtitle={
        editing
          ? 'Changes save to this book only.'
          : 'Search by title or ISBN to fill the details in, or type them yourself.'
      }
      onClose={onClose}
      busy={saving || uploading}
      wide
    >
      <div className="space-y-6">
        {/* Quick Add lookup (new books only) */}
        {!editing ? (
          <section className="rounded-none border border-[#e3d9c6] bg-[#f7f1e6] p-4">
            <h4 className="text-sm font-bold text-[#5a6478]">Quick Add</h4>
            <p className="mt-1 text-sm text-[#5a6478]">
              Type the book title or ISBN and pick the match. Title, author, description, cover
              and category fill in for you.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={lookupQuery}
                onChange={e => setLookupQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    runLookup()
                  }
                }}
                placeholder="Book title or ISBN, for example 9780735211292"
                className={inputCls}
                aria-label="Search by title or ISBN"
              />
              <button
                type="button"
                onClick={runLookup}
                disabled={lookupBusy}
                className={`${btnSecondary} shrink-0`}
              >
                {lookupBusy ? 'Searching...' : 'Search'}
              </button>
            </div>
            {lookupMessage ? <p className="mt-3 text-sm text-[#5a6478]">{lookupMessage}</p> : null}
            {lookupResults && lookupResults.length > 0 ? (
              <ul className="mt-3 divide-y divide-[#e3d9c6] rounded-none border border-[#e3d9c6] bg-[#ffffff]">
                {lookupResults.map((result, i) => (
                  <li key={`${result.title}-${result.isbn ?? i}`}>
                    <button
                      type="button"
                      onClick={() => applyLookupResult(result)}
                      className="flex min-h-[44px] w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-[#f7f1e6]"
                    >
                      {result.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={result.coverUrl}
                          alt=""
                          className="aspect-[2/3] w-10 shrink-0 rounded-none border border-[#e3d9c6] object-cover"
                        />
                      ) : (
                        <span className="flex aspect-[2/3] w-10 shrink-0 items-center justify-center rounded-none bg-[#efe9db] text-xs text-[#5a6478]">
                          No cover
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[#5a6478]">
                          {result.title}
                        </span>
                        <span className="block truncate text-sm text-[#5a6478]">
                          {result.author || 'Unknown author'}
                          {result.isbn ? ` · ISBN ${result.isbn}` : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {/* Duplicate warning */}
        {duplicate ? (
          <section className="rounded-none border border-amber-300 bg-amber-50 p-4" role="alert">
            <h4 className="text-sm font-bold text-amber-900">This book is already in your store</h4>
            <p className="mt-1 text-sm leading-relaxed text-amber-900/80">
              “{duplicate.title}” by {duplicate.author} already exists with{' '}
              {formatNaira(effectivePrice(duplicate))} and {duplicate.stock} in stock. It cannot
              be saved as a second copy. Updating from this form REPLACES its stock with{' '}
              {Math.max(0, Math.floor(Number(form.stock) || 0))} (not added on top) and replaces
              its price. Or open the existing book and edit it.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={handleUpdateExisting}
                disabled={saving}
                className={btnPrimary}
              >
                {saving ? 'Updating...' : 'Update existing stock and price'}
              </button>
              <button
                type="button"
                onClick={() => onLoadExisting(duplicate)}
                disabled={saving}
                className={btnSecondary}
              >
                Edit existing book instead
              </button>
            </div>
          </section>
        ) : null}

        {/* Details */}
        <section className="space-y-4">
          <Field label="Title">
            <input
              value={form.title ?? ''}
              onChange={e => set({ title: e.target.value })}
              placeholder="For example Atomic Habits"
              className={inputCls}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Author">
              <input
                value={form.author ?? ''}
                onChange={e => set({ author: e.target.value })}
                placeholder="For example James Clear"
                className={inputCls}
              />
            </Field>
            <Field label="ISBN (optional)">
              <input
                value={form.isbn ?? ''}
                onChange={e => set({ isbn: e.target.value })}
                placeholder="9780735211292"
                inputMode="numeric"
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              value={form.description ?? ''}
              onChange={e => set({ description: e.target.value })}
              placeholder="A short summary customers will read on the book page."
              rows={3}
              className={textareaCls}
            />
          </Field>
        </section>

        {/* Price, cost, stock, margin */}
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Selling price (₦)">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={price || ''}
                onChange={e => set({ price: e.target.value === '' ? 0 : Number(e.target.value) })}
                placeholder="5000"
                className={inputCls}
              />
            </Field>
            <Field label="Cost price (₦)" hint="What you paid for the book. Customers never see this.">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={cost || ''}
                onChange={e =>
                  set({ costPrice: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                placeholder="4000"
                className={inputCls}
              />
            </Field>
            <Field
              label="Sale price (₦, optional)"
              hint="Lower than the selling price to put the book on deal. Leave blank for no deal."
            >
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={sale ?? ''}
                onChange={e =>
                  set({ salePrice: e.target.value === '' ? undefined : Number(e.target.value) })
                }
                placeholder="No sale price"
                className={inputCls}
              />
            </Field>
            <Field label="Stock quantity">
              <input
                type="number"
                min="0"
                inputMode="numeric"
                value={form.stock ?? ''}
                onChange={e =>
                  set({ stock: e.target.value === '' ? 0 : Number(e.target.value) })
                }
                placeholder="10"
                className={inputCls}
              />
            </Field>
          </div>

          {price > 0 && cost > 0 ? (
            <div
              className={`space-y-1 rounded-none border p-3 ${
                effective - cost < 0
                  ? 'border-red-200 bg-red-50'
                  : 'border-[#e3d9c6] bg-[#f7f1e6]'
              }`}
            >
              <MarginLine label="Margin at selling price" margin={price - cost} base={price} />
              {saleIsRealDiscount ? (
                <MarginLine label="Margin at sale price" margin={sale! - cost} base={sale!} />
              ) : null}
            </div>
          ) : null}
          {sale != null && price > 0 && !saleIsRealDiscount ? (
            <p className="rounded-none border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              The sale price is not lower than the selling price, so customers will pay{' '}
              {formatNaira(price)}. Lower the sale price to run a deal.
            </p>
          ) : null}
        </section>

        {/* Category */}
        <section className="space-y-3">
          <Field
            label="Category"
            hint={
              categoryIsNew
                ? `“${form.category}” is new. It will be added to your categories when you save.`
                : undefined
            }
          >
            <AdminSelect
              value={form.category ?? ''}
              onChange={e => set({ category: e.target.value })}
              aria-label="Category"
            >
              <option value="">Select a category</option>
              {categoryIsNew ? (
                <option value={form.category}>{form.category} (new)</option>
              ) : null}
              {categories.map(cat => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </AdminSelect>
          </Field>
          {addingCategory ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={newCategoryName}
                onChange={e => setNewCategoryName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddCategory()
                  }
                }}
                placeholder="New category name"
                className={inputCls}
                aria-label="New category name"
                autoFocus
              />
              <button
                type="button"
                onClick={handleAddCategory}
                disabled={categoryBusy || !newCategoryName.trim()}
                className={`${btnSecondary} shrink-0`}
              >
                {categoryBusy ? 'Adding...' : 'Add category'}
              </button>
              <button
                type="button"
                onClick={() => setAddingCategory(false)}
                className={`${btnQuiet} shrink-0`}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingCategory(true)}
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-terracotta hover:underline"
            >
              Add a new category
            </button>
          )}
        </section>

        {/* Cover */}
        <section className="space-y-3">
          <p className="text-sm font-semibold text-[#5a6478]">Cover photo</p>
          <div className="flex items-start gap-4">
            {form.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.coverUrl}
                alt="Cover preview"
                className="aspect-[2/3] w-24 shrink-0 rounded-none border border-[#e3d9c6] object-cover"
              />
            ) : (
              <div className="flex aspect-[2/3] w-24 shrink-0 items-center justify-center rounded-none border border-dashed border-charcoal/25 bg-[#f7f1e6] px-2 text-center text-xs text-[#5a6478]">
                No cover yet
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-3">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleCoverUpload}
                className="hidden"
                aria-label="Upload cover photo"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                disabled={uploading}
                className={`${btnSecondary} w-full sm:w-auto`}
              >
                {uploading ? 'Uploading...' : 'Take or choose a cover photo'}
              </button>
              <Field label="Or paste a cover image link">
                <input
                  type="url"
                  value={form.coverUrl ?? ''}
                  onChange={e => set({ coverUrl: e.target.value })}
                  placeholder="https://example.com/cover.jpg"
                  className={inputCls}
                />
              </Field>
              {form.coverUrl ? (
                <button
                  type="button"
                  onClick={() => set({ coverUrl: '' })}
                  className="inline-flex min-h-[44px] items-center text-sm font-semibold text-red-600 hover:underline"
                >
                  Remove cover
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Tags */}
        <section>
          <p className="text-sm font-semibold text-[#5a6478]">Homepage tags</p>
          <div className="mt-2 divide-y divide-[#e3d9c6] rounded-none border border-[#e3d9c6]">
            {(
              [
                { key: 'featured', label: 'HOT', description: 'Shows in the Hot Picks section' },
                { key: 'preOrder', label: 'Pre-order', description: 'Not in stock yet, taking advance orders' },
                { key: 'bestSeller', label: 'Best seller', description: 'Shows in the Best Sellers section' },
              ] as { key: 'featured' | 'preOrder' | 'bestSeller'; label: string; description: string }[]
            ).map(({ key, label, description }) => (
              <label
                key={key}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 px-3 py-2"
              >
                <input
                  type="checkbox"
                  checked={!!form[key]}
                  onChange={e => set({ [key]: e.target.checked } as Partial<Book>)}
                  className="h-5 w-5 shrink-0 accent-terracotta"
                />
                <span>
                  <span className="block text-sm font-semibold text-[#5a6478]">{label}</span>
                  <span className="block text-xs text-[#5a6478]">{description}</span>
                </span>
              </label>
            ))}
          </div>
        </section>

        {/* Status */}
        <section>
          <p className="text-sm font-semibold text-[#5a6478]">Status</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Book status">
            {(
              [
                { value: 'draft', label: 'Draft', description: 'Hidden from customers' },
                { value: 'published', label: 'Published', description: 'Live in the store' },
              ] as const
            ).map(option => {
              const selected = (form.status ?? 'published') === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => set({ status: option.value })}
                  aria-pressed={selected}
                  className={`min-h-[44px] rounded-none border px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'border-terracotta bg-terracotta/10 text-[#5a6478]'
                      : 'border-charcoal/20 bg-[#ffffff] text-[#5a6478] hover:bg-[#f7f1e6]'
                  }`}
                >
                  <span className="block text-sm font-bold">{option.label}</span>
                  <span className="block text-xs">{option.description}</span>
                </button>
              )
            })}
          </div>
          <p className={hintCls}>
            Drafts stay in your admin only, so you can finish the details later.
          </p>
        </section>

        {formError ? (
          <p className="rounded-none border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700" role="alert">
            {formError}
          </p>
        ) : null}

        {/* Actions: one primary */}
        <div className="sticky bottom-0 -mx-4 border-t border-[#e3d9c6] bg-[#ffffff] px-4 pb-1 pt-3 sm:-mx-6 sm:px-6">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={onClose} disabled={saving} className={btnQuiet}>
              Cancel
            </button>
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => handleSave(form.status === 'draft' ? 'draft' : 'published')}
                disabled={saving || uploading || !!duplicate}
                className={btnPrimary}
              >
                {saving
                  ? 'Saving...'
                  : form.status === 'draft'
                    ? 'Save draft'
                    : editing
                      ? 'Save and publish'
                      : 'Publish book'}
              </button>
            </div>
          </div>
          {duplicate ? (
            <p className="pt-2 text-center text-xs text-[#5a6478] sm:text-right">
              Resolve the duplicate warning above to save.
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}
