'use client'

import { useMemo, useState } from 'react'
import type { Book } from '@/lib/types'
import {
  Badge,
  EmptyState,
  SectionHeader,
  btnDangerQuiet,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  cardCls,
  effectivePrice,
  formatNaira,
  inputCls,
} from './ui'

type StatusFilter = 'all' | 'published' | 'draft'
type TagField = 'featured' | 'preOrder' | 'bestSeller'

const TAGS: { field: TagField; label: string }[] = [
  { field: 'featured', label: 'HOT' },
  { field: 'preOrder', label: 'Pre-order' },
  { field: 'bestSeller', label: 'Best seller' },
]

function bookStatus(book: Book): 'draft' | 'published' {
  return book.status === 'draft' ? 'draft' : 'published'
}

function PriceCell({ book }: { book: Book }) {
  const effective = effectivePrice(book)
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="whitespace-nowrap font-semibold text-[#5a6478]">
        {formatNaira(effective)}
      </span>
      {effective < book.price ? (
        <span className="whitespace-nowrap text-sm text-[#5a6478] line-through">
          {formatNaira(book.price)}
        </span>
      ) : null}
    </span>
  )
}

function TagToggles({
  book,
  onToggleTag,
}: {
  book: Book
  onToggleTag: (book: Book, field: TagField) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TAGS.map(({ field, label }) => {
        const active = !!book[field]
        return (
          <button
            key={field}
            type="button"
            onClick={() => onToggleTag(book, field)}
            aria-pressed={active}
            title={`${active ? 'Remove' : 'Add'} ${label} tag`}
            className={`inline-flex min-h-[44px] items-center rounded-none border px-3 text-xs font-bold uppercase tracking-wide transition-colors ${
              active
                ? 'border-terracotta bg-terracotta/10 text-terracotta'
                : 'border-[#e3d9c6] bg-[#ffffff] text-[#5a6478] hover:border-terracotta/50 hover:text-terracotta'
            }`}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

export default function BooksSection({
  books,
  loading,
  actionId,
  onAdd,
  onBulkImport,
  onEdit,
  onDelete,
  onToggleTag,
  onDownloadCsv,
  onDownloadPdf,
  lowStockThreshold = 3,
}: {
  books: Book[]
  loading: boolean
  actionId: string | null
  onAdd: () => void
  onBulkImport: () => void
  onEdit: (book: Book) => void
  onDelete: (book: Book) => void
  onToggleTag: (book: Book, field: TagField) => void
  onDownloadCsv: () => void
  onDownloadPdf: () => void
  lowStockThreshold?: number
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const counts = useMemo(
    () => ({
      all: books.length,
      published: books.filter(b => bookStatus(b) === 'published').length,
      draft: books.filter(b => bookStatus(b) === 'draft').length,
    }),
    [books]
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return books.filter(book => {
      if (statusFilter !== 'all' && bookStatus(book) !== statusFilter) return false
      if (!q) return true
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        (book.isbn ?? '').toLowerCase().includes(q) ||
        (book.category ?? '').toLowerCase().includes(q)
      )
    })
  }, [books, search, statusFilter])

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Books"
        subtitle={`${counts.published} published · ${counts.draft} draft${counts.draft === 1 ? '' : 's'}`}
        action={
          <>
            <button type="button" onClick={onBulkImport} className={btnSecondary}>
              Bulk import
            </button>
            <button type="button" onClick={onAdd} className={btnPrimary}>
              Add book
            </button>
          </>
        }
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search title, author, ISBN or category"
          aria-label="Search books"
          className={`${inputCls} md:max-w-sm`}
        />
        <div
          className="grid h-[52px] grid-cols-3 items-stretch overflow-hidden rounded-none border border-[#e3d9c6] bg-[#ffffff] md:w-[430px]"
          role="group"
          aria-label="Filter by status"
        >
          {(
            [
              { value: 'all', label: `All (${counts.all})` },
              { value: 'published', label: `Published (${counts.published})` },
              { value: 'draft', label: `Drafts (${counts.draft})` },
            ] as { value: StatusFilter; label: string }[]
          ).map(option => (
            <button
              key={option.value}
              type="button"
              onClick={() => setStatusFilter(option.value)}
              aria-pressed={statusFilter === option.value}
              className={`flex h-full min-h-[52px] w-full items-center justify-center whitespace-nowrap rounded-none border-r border-[#e3d9c6] px-1 text-center text-xs font-semibold leading-tight transition-colors last:border-r-0 sm:px-3 sm:text-sm ${
                statusFilter === option.value
                  ? 'bg-[#1e3777] text-white'
                  : 'text-[#5a6478] hover:bg-[#f7f1e6]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex items-center md:ml-auto">
          <button type="button" onClick={onDownloadCsv} className={btnQuiet}>
            Inventory CSV
          </button>
          <button type="button" onClick={onDownloadPdf} className={btnQuiet}>
            PDF
          </button>
        </div>
      </div>

      {loading ? (
        <EmptyState>Loading books...</EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState>
          {books.length === 0
            ? 'No books yet. Add your first book, or bulk import a list.'
            : 'No books match this search and filter.'}
        </EmptyState>
      ) : (
        <>
          {/* Phone: one card per book, nothing clipped, actions in reach */}
          <ul className="space-y-3 md:hidden">
            {visible.map(book => (
              <li key={book.id} className={`${cardCls} p-4`}>
                <div className="flex gap-3">
                  {book.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={book.coverUrl}
                      alt=""
                      className="aspect-[2/3] w-14 shrink-0 rounded-none border border-[#e3d9c6] object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[2/3] w-14 shrink-0 items-center justify-center rounded-none bg-[#efe9db] text-xs text-[#5a6478]">
                      No cover
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-[#1e3777]">{book.title}</p>
                    <p className="mt-0.5 text-sm text-[#5a6478]">{book.author}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={bookStatus(book) === 'draft' ? 'amber' : 'green'}>
                        {bookStatus(book) === 'draft' ? 'Draft' : 'Published'}
                      </Badge>
                      {book.stock === 0 ? <Badge tone="red">Out of stock</Badge> : book.stock <= lowStockThreshold ? <Badge tone="red">Low stock</Badge> : null}
                    </div>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                      Price
                    </dt>
                    <dd className="mt-0.5 min-w-0">
                      <PriceCell book={book} />
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                      Stock
                    </dt>
                    <dd
                      className={`mt-0.5 font-semibold ${book.stock <= lowStockThreshold ? 'text-red-600' : 'text-[#5a6478]'}`}
                    >
                      {book.stock}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                      Category
                    </dt>
                    <dd className="mt-0.5 truncate text-[#5a6478]">{book.category || 'None'}</dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <TagToggles book={book} onToggleTag={onToggleTag} />
                </div>
                <div className="mt-3 flex gap-2 border-t border-[#e3d9c6] pt-3">
                  <button
                    type="button"
                    onClick={() => onEdit(book)}
                    className={`${btnSecondary} flex-1`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(book)}
                    disabled={actionId === book.id}
                    className={`${btnDangerQuiet} flex-1`}
                  >
                    {actionId === book.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop table */}
          <div className={`${cardCls} hidden overflow-hidden md:block`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#e3d9c6] bg-[#f7f1e6] text-left">
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Book</th>
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Status</th>
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Price</th>
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Stock</th>
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Category</th>
                  <th className="px-4 py-3 font-semibold text-[#5a6478]">Tags</th>
                  <th className="px-4 py-3 text-right font-semibold text-[#5a6478]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3d9c6]">
                {visible.map(book => (
                  <tr key={book.id} className="align-middle hover:bg-[#f7f1e6]/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {book.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={book.coverUrl}
                            alt=""
                            className="aspect-[2/3] w-10 shrink-0 rounded-none border border-[#e3d9c6] object-cover"
                          />
                        ) : (
                          <div className="flex aspect-[2/3] w-10 shrink-0 items-center justify-center rounded-none bg-[#efe9db] text-xs text-[#5a6478]">
                            No cover
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-[#5a6478]">{book.title}</p>
                          <p className="text-[#5a6478]">{book.author}</p>
                          {book.isbn ? (
                            <p className="text-xs text-[#5a6478]">ISBN {book.isbn}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={bookStatus(book) === 'draft' ? 'amber' : 'green'}>
                        {bookStatus(book) === 'draft' ? 'Draft' : 'Published'}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <PriceCell book={book} />
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-semibold ${book.stock <= lowStockThreshold ? 'text-red-600' : 'text-[#5a6478]'}`}
                      >
                        {book.stock}
                      </span>
                      {book.stock === 0 ? (
                        <span className="block text-xs text-red-500">Out of stock</span>
                      ) : book.stock <= lowStockThreshold ? (
                        <span className="block text-xs text-red-500">Low stock</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[#5a6478]">{book.category || 'None'}</td>
                    <td className="px-4 py-3">
                      <TagToggles book={book} onToggleTag={onToggleTag} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onEdit(book)}
                          className={`${btnSecondary} min-w-[76px]`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(book)}
                          disabled={actionId === book.id}
                          className={`${btnDangerQuiet} min-w-[76px]`}
                        >
                          {actionId === book.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-sm text-[#5a6478]">
            Showing {visible.length} of {books.length} books
          </p>
        </>
      )}
    </div>
  )
}
