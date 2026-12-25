'use client'

import { useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import type { Book } from '@/lib/types'
import type { BulkDuplicateMode, BulkImportResult } from '@/app/actions/books'
import {
  Badge,
  Modal,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  inputCls,
  textareaCls,
} from './ui'

type PreviewRow = {
  rowNum: number
  book: Omit<Book, 'id'>
  valid: boolean
  error?: string
  include: boolean
  duplicate: boolean
}

const TEMPLATE_HEADERS =
  'title,author,price,sale_price,cost_price,category,cover_url,description,stock,featured,pre_order,best_seller,isbn,status'
const TEMPLATE_EXAMPLE =
  '"Atomic Habits","James Clear","5000","","4000","Non-Fiction","https://example.com/cover.jpg","Build good habits and break bad ones.","10","false","false","false","9780735211292","published"'

function normalizeKey(title: string, author: string) {
  return `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`
}

function parseBool(value: unknown): boolean {
  const v = String(value ?? '').trim().toLowerCase()
  return v === 'true' || v === '1' || v === 'yes'
}

function parseOptionalNumber(value: unknown): number | undefined {
  const v = String(value ?? '').trim()
  if (!v) return undefined
  const n = Number(v.replace(/[₦,]/g, ''))
  return Number.isFinite(n) ? n : undefined
}

function rowError(book: Partial<Omit<Book, 'id'>>): string | undefined {
  if (!book.title?.trim()) return 'Missing title'
  if (!book.author?.trim()) return 'Missing author'
  if (!book.price || !Number.isFinite(book.price) || book.price <= 0) return 'Price must be above ₦0'
  if (book.stock == null || !Number.isFinite(book.stock) || book.stock < 0) return 'Stock is missing or invalid'
  if (book.salePrice != null && book.salePrice < 0) return 'Sale price cannot be negative'
  return undefined
}

/** Turn one spreadsheet-style record (header names or pasted columns) into a preview row. */
function toPreviewRow(
  raw: Record<string, unknown>,
  rowNum: number,
  existingKeys: Set<string>
): PreviewRow {
  const get = (...names: string[]) => {
    for (const name of names) {
      if (raw[name] !== undefined && String(raw[name]).trim() !== '') return raw[name]
    }
    return undefined
  }
  const statusRaw = String(get('status') ?? '').trim().toLowerCase()
  const book: Omit<Book, 'id'> = {
    title: String(get('title') ?? '').trim(),
    author: String(get('author') ?? '').trim(),
    price: parseOptionalNumber(get('price')) ?? 0,
    salePrice: parseOptionalNumber(get('sale_price', 'saleprice', 'sale price')),
    costPrice: parseOptionalNumber(get('cost_price', 'costprice', 'cost price')),
    category: String(get('category') ?? '').trim(),
    coverUrl: String(get('cover_url', 'coverurl', 'cover url', 'cover') ?? '').trim() || undefined,
    description: String(get('description') ?? '').trim() || undefined,
    stock: parseOptionalNumber(get('stock', 'quantity')) ?? -1,
    featured: parseBool(get('featured', 'hot')),
    preOrder: parseBool(get('pre_order', 'preorder', 'pre-order')),
    bestSeller: parseBool(get('best_seller', 'bestseller', 'best seller')),
    isbn: String(get('isbn') ?? '').trim() || undefined,
    status: statusRaw === 'draft' ? 'draft' : 'published',
  }
  const statusError =
    statusRaw && statusRaw !== 'draft' && statusRaw !== 'published'
      ? `Status must be draft or published, not "${statusRaw}"`
      : undefined
  const error = statusError ?? rowError(book)
  return {
    rowNum,
    book,
    valid: !error,
    error,
    include: !error,
    duplicate:
      !!book.title && !!book.author && existingKeys.has(normalizeKey(book.title, book.author)),
  }
}

export default function BulkImport({
  existingBooks,
  onClose,
  onImport,
  notify,
}: {
  existingBooks: Book[]
  onClose: () => void
  onImport: (rows: Omit<Book, 'id'>[], mode: BulkDuplicateMode) => Promise<BulkImportResult>
  notify: (type: 'success' | 'error', message: string) => void
}) {
  const [source, setSource] = useState<'file' | 'paste'>('file')
  const [pasteText, setPasteText] = useState('')
  const [preview, setPreview] = useState<PreviewRow[]>([])
  const [duplicateMode, setDuplicateMode] = useState<BulkDuplicateMode>('skip')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<BulkImportResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const existingKeys = useMemo(
    () => new Set(existingBooks.map(b => normalizeKey(b.title, b.author))),
    [existingBooks]
  )

  const summary = useMemo(() => {
    const included = preview.filter(r => r.valid && r.include)
    return {
      total: preview.length,
      invalid: preview.filter(r => !r.valid).length,
      excluded: preview.filter(r => r.valid && !r.include).length,
      duplicates: included.filter(r => r.duplicate).length,
      toImport: included.length,
    }
  }, [preview])

  function downloadTemplate() {
    const csv =
      'data:text/csv;charset=utf-8,' +
      encodeURIComponent([TEMPLATE_HEADERS, TEMPLATE_EXAMPLE].join('\n'))
    const a = document.createElement('a')
    a.href = csv
    a.download = 'book_import_template.csv'
    a.click()
  }

  function parseRecords(records: Record<string, unknown>[], firstRowNum: number) {
    const rows = records
      .filter(record => Object.values(record).some(v => String(v ?? '').trim() !== ''))
      .map((record, i) => toPreviewRow(record, firstRowNum + i, existingKeys))
    setPreview(rows)
    setResult(null)
    if (rows.length === 0) {
      notify('error', 'No book rows found. Check the file or pasted text and try again.')
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: h => h.trim().toLowerCase(),
      complete: results => parseRecords(results.data as Record<string, unknown>[], 2),
      error: () => notify('error', 'Could not read that file. Make sure it is a valid CSV.'),
    })
  }

  function handlePaste() {
    const text = pasteText.trim()
    if (!text) {
      notify('error', 'Paste your book rows first.')
      return
    }
    const firstLine = text.split(/\r?\n/)[0].toLowerCase()
    if (firstLine.includes('title') && firstLine.includes('author')) {
      // Full CSV with a header row, same shape as the template.
      const parsed = Papa.parse<Record<string, unknown>>(text, {
        header: true,
        skipEmptyLines: true,
        transformHeader: h => h.trim().toLowerCase(),
      })
      parseRecords(parsed.data, 2)
      return
    }
    // Simple rows copied from a spreadsheet or typed by hand:
    // Title, Author, Price, Stock, Category (tab or comma separated).
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true })
    const records = (parsed.data as string[][]).map(cols => ({
      title: cols[0],
      author: cols[1],
      price: cols[2],
      stock: cols[3],
      category: cols[4],
      isbn: cols[5],
    }))
    parseRecords(records, 1)
  }

  function updateRow(rowNum: number, patch: Partial<PreviewRow>) {
    setPreview(prev =>
      prev.map(row => {
        if (row.rowNum !== rowNum) return row
        const next = { ...row, ...patch }
        if (patch.book) {
          const error = rowError(next.book)
          next.valid = !error
          next.error = error
          if (error) next.include = false
          else if (!row.valid) next.include = true
        }
        return next
      })
    )
  }

  async function handleImport() {
    const rows = preview.filter(r => r.valid && r.include).map(r => r.book)
    if (rows.length === 0) return
    setImporting(true)
    try {
      const importResult = await onImport(rows, duplicateMode)
      setResult(importResult)
      setPreview([])
      setPasteText('')
    } catch (error: any) {
      notify('error', error?.message || 'Bulk import failed. Nothing was imported.')
    } finally {
      setImporting(false)
    }
  }

  return (
    <Modal
      title="Bulk import books"
      subtitle="Upload a CSV or paste rows, check the preview, then import."
      onClose={onClose}
      busy={importing}
      wide
    >
      {result ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-[#5a6478]">Import complete</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-none border border-green-200 bg-green-50 p-4 text-center">
              <p className="text-3xl font-bold text-green-700">{result.added}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wide text-green-700">Added</p>
            </div>
            <div className="rounded-none border border-blue-200 bg-blue-50 p-4 text-center">
              <p className="text-3xl font-bold text-blue-700">{result.updated}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wide text-blue-700">Updated</p>
            </div>
            <div className="rounded-none border border-amber-200 bg-amber-50 p-4 text-center">
              <p className="text-3xl font-bold text-amber-700">{result.skipped}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wide text-amber-700">Skipped</p>
            </div>
          </div>
          <p className="text-sm text-[#5a6478]">
            Skipped rows were duplicates you chose to skip or rows the server could not import.
          </p>
          {result.warning ? (
            <p className="rounded-none border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900" role="alert">
              {result.warning}
            </p>
          ) : null}
          <button type="button" onClick={onClose} className={`${btnPrimary} w-full`}>
            Done
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-none border border-[#e3d9c6] bg-[#f7f1e6] p-4">
            <h4 className="text-sm font-bold text-[#5a6478]">Start from the template</h4>
            <p className="mt-1 text-sm leading-relaxed text-[#5a6478]">
              One book per row. Title, author, price and stock are required. ISBN and status
              (draft or published) are optional. Cover must be an image link.
            </p>
            <button type="button" onClick={downloadTemplate} className={`${btnSecondary} mt-3`}>
              Download template CSV
            </button>
          </section>

          <section>
            <div
              className="grid grid-cols-2 gap-1 rounded-none border border-[#e3d9c6] bg-[#ffffff] p-1"
              role="group"
              aria-label="Import source"
            >
              {(
                [
                  { value: 'file', label: 'Upload CSV file' },
                  { value: 'paste', label: 'Paste rows' },
                ] as const
              ).map(option => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSource(option.value)}
                  aria-pressed={source === option.value}
                  className={`min-h-[44px] rounded-none px-3 text-sm font-semibold transition-colors ${
                    source === option.value
                      ? 'bg-[#1e3777] text-white'
                      : 'text-[#5a6478] hover:bg-[#f7f1e6]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {source === 'file' ? (
              <div className="mt-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFile}
                  className="hidden"
                  aria-label="Upload CSV file"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`${btnSecondary} w-full`}
                >
                  Choose CSV file
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <textarea
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                  rows={6}
                  placeholder={
                    'Paste rows here. Either the full template CSV with its header row, or simple lines like:\nAtomic Habits, James Clear, 5000, 10, Non-Fiction'
                  }
                  className={textareaCls}
                  aria-label="Paste book rows"
                />
                <p className="text-xs leading-relaxed text-[#5a6478]">
                  Simple lines are read as Title, Author, Price, Stock, Category. Rows copied
                  from a spreadsheet work too.
                </p>
                <button type="button" onClick={handlePaste} className={`${btnSecondary} w-full`}>
                  Preview pasted rows
                </button>
              </div>
            )}
          </section>

          {preview.length > 0 ? (
            <section className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-[#5a6478]">
                  Preview: {summary.toImport} to import
                  {summary.duplicates > 0 ? `, ${summary.duplicates} already in store` : ''}
                  {summary.invalid > 0 ? `, ${summary.invalid} invalid` : ''}
                  {summary.excluded > 0 ? `, ${summary.excluded} unticked` : ''}
                </h4>
                <p className="mt-1 text-sm text-[#5a6478]">
                  Untick any row to leave it out. You can fix the price and stock here before
                  importing.
                </p>
              </div>

              <ul className="max-h-[46dvh] divide-y divide-[#e3d9c6] overflow-y-auto rounded-none border border-[#e3d9c6]">
                {preview.map(row => (
                  <li
                    key={row.rowNum}
                    className={`p-3 ${row.valid ? 'bg-[#ffffff]' : 'bg-red-500/10'}`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={row.include}
                        disabled={!row.valid}
                        onChange={e => updateRow(row.rowNum, { include: e.target.checked })}
                        aria-label={`Include row ${row.rowNum}`}
                        className="mt-1 h-5 w-5 shrink-0 accent-terracotta disabled:opacity-40"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold leading-snug text-[#5a6478]">
                          {row.book.title || 'Untitled'}{' '}
                          <span className="font-normal text-[#5a6478]">
                            by {row.book.author || 'unknown author'}
                          </span>
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-[#5a6478]">Row {row.rowNum}</span>
                          {row.duplicate ? <Badge tone="amber">Already in store</Badge> : null}
                          {row.book.status === 'draft' ? <Badge tone="neutral">Draft</Badge> : null}
                          {!row.valid ? <Badge tone="red">{row.error}</Badge> : null}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className="mb-1 block text-xs font-semibold text-[#5a6478]">
                              Price (₦)
                            </span>
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.book.price || ''}
                              onChange={e =>
                                updateRow(row.rowNum, {
                                  book: {
                                    ...row.book,
                                    price: e.target.value === '' ? 0 : Number(e.target.value),
                                  },
                                })
                              }
                              className={inputCls}
                              aria-label={`Price for row ${row.rowNum}`}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs font-semibold text-[#5a6478]">
                              Stock
                            </span>
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              value={row.book.stock >= 0 ? row.book.stock : ''}
                              onChange={e =>
                                updateRow(row.rowNum, {
                                  book: {
                                    ...row.book,
                                    stock: e.target.value === '' ? -1 : Number(e.target.value),
                                  },
                                })
                              }
                              className={inputCls}
                              aria-label={`Stock for row ${row.rowNum}`}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <fieldset>
                <legend className="text-sm font-bold text-[#5a6478]">
                  Books that are already in your store
                </legend>
                <div className="mt-2 space-y-2">
                  {(
                    [
                      {
                        value: 'skip',
                        label: 'Skip them',
                        description: 'Leave existing books exactly as they are.',
                      },
                      {
                        value: 'update',
                        label: 'Update stock and prices',
                        description:
                          'Set stock, selling price, and sale or cost price when given. Nothing else changes.',
                      },
                    ] as { value: BulkDuplicateMode; label: string; description: string }[]
                  ).map(option => (
                    <label
                      key={option.value}
                      className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-none border p-3 transition-colors ${
                        duplicateMode === option.value
                          ? 'border-terracotta bg-terracotta/5'
                          : 'border-[#e3d9c6] bg-[#ffffff] hover:bg-[#f7f1e6]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="bulk-duplicate-mode"
                        value={option.value}
                        checked={duplicateMode === option.value}
                        onChange={() => setDuplicateMode(option.value)}
                        className="mt-0.5 h-5 w-5 shrink-0 accent-terracotta"
                      />
                      <span>
                        <span className="block text-sm font-semibold text-[#5a6478]">
                          {option.label}
                        </span>
                        <span className="block text-xs leading-relaxed text-[#5a6478]">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="sticky bottom-0 -mx-4 border-t border-[#e3d9c6] bg-[#ffffff] px-4 pb-1 pt-3 sm:-mx-6 sm:px-6">
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => setPreview([])}
                    disabled={importing}
                    className={btnQuiet}
                  >
                    Clear preview
                  </button>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={importing || summary.toImport === 0}
                    className={`${btnPrimary} flex-1`}
                  >
                    {importing
                      ? 'Importing...'
                      : `Import ${summary.toImport} book${summary.toImport === 1 ? '' : 's'}`}
                  </button>
                </div>
                {summary.duplicates > 0 ? (
                  <p className="pt-2 text-center text-xs text-[#5a6478] sm:text-right">
                    {summary.duplicates} duplicate{summary.duplicates === 1 ? '' : 's'} will be{' '}
                    {duplicateMode === 'update' ? 'updated' : 'skipped'}.
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </Modal>
  )
}
