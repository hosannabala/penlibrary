'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase'
import { requireAdmin } from '@/lib/server-auth'
import type { Book } from '@/lib/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * The isbn / status columns are added by a separate migration. Until it runs
 * on the live database, inserts and updates that mention those columns fail.
 * Detect that specific failure so we can retry without the optional fields
 * instead of breaking book saving altogether.
 */
function isMissingOptionalColumn(error: any): boolean {
  if (!error) return false
  const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase()
  const mentionsColumn = text.includes('isbn') || text.includes('status')
  return mentionsColumn && (
    error.code === 'PGRST204' || // PostgREST: column not found in schema cache
    error.code === '42703' || // Postgres: undefined column
    text.includes('column') ||
    text.includes('schema cache')
  )
}

function stripOptionalColumns<T extends Record<string, any>>(row: T): T {
  const copy = { ...row }
  delete copy.isbn
  delete copy.status
  return copy
}

function bookToRow(book: Omit<Book, 'id'>): Record<string, any> {
  return {
    title: book.title.trim(),
    author: book.author.trim(),
    price: book.price,
    sale_price: book.salePrice ?? null,
    cost_price: book.costPrice ?? null,
    category: book.category?.trim() ? book.category.trim() : null,
    cover_url: book.coverUrl?.trim() ? book.coverUrl.trim() : null,
    description: book.description?.trim() ? book.description.trim() : null,
    featured: book.featured ?? false,
    stock: book.stock,
    pre_order: book.preOrder ?? false,
    best_seller: book.bestSeller ?? false,
    isbn: book.isbn?.trim() ? book.isbn.trim() : null,
    status: book.status === 'draft' ? 'draft' : 'published',
  }
}

function revalidateBookPaths(id?: string) {
  revalidatePath('/')
  revalidatePath('/catalog')
  revalidatePath('/admin')
  if (id) revalidatePath(`/catalog/${id}`)
}

const DRAFT_MIGRATION_ERROR =
  'Drafts need the database update first (isbn/status migration not applied yet). ' +
  'Nothing was saved, so this book is NOT live. Run the migration, or save it as published.'

function duplicateError(book: { title: string; author: string }) {
  return new Error(`"${book.title}" by ${book.author} already exists in inventory.`)
}

// ─── Admin book read ──────────────────────────────────────────────────────────

/**
 * Admin book list. Reads every column and maps isbn/status when present, so
 * the admin keeps working before and after the isbn/status migration.
 * Books with no status value are treated as published.
 */
export async function getAdminBooksAction(): Promise<Book[]> {
  await requireAdmin()
  const db = createServerClient()
  const { data, error } = await db
    .from('books')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r: any) => ({
    id: r.id,
    title: r.title,
    author: r.author,
    price: Number(r.price),
    salePrice: r.sale_price != null ? Number(r.sale_price) : undefined,
    costPrice: r.cost_price != null ? Number(r.cost_price) : undefined,
    category: r.category ?? '',
    coverUrl: r.cover_url ?? undefined,
    description: r.description ?? undefined,
    featured: r.featured ?? false,
    stock: r.stock ?? 0,
    preOrder: r.pre_order ?? false,
    bestSeller: r.best_seller ?? false,
    isbn: r.isbn ?? undefined,
    status: r.status === 'draft' ? 'draft' : 'published',
    createdAt: r.created_at ?? undefined,
  }))
}

// ─── Single book create / update / delete ─────────────────────────────────────

export async function addBookAction(book: Omit<Book, 'id'>) {
  await requireAdmin()
  const db = createServerClient()
  const row = bookToRow(book)
  let { data, error } = await db.from('books').insert(row).select().single()
  if (error && isMissingOptionalColumn(error) && row.status === 'draft') {
    // Never silently publish a book Mohammed asked to keep as a draft.
    throw new Error(DRAFT_MIGRATION_ERROR)
  }
  if (error && isMissingOptionalColumn(error)) {
    ;({ data, error } = await db.from('books').insert(stripOptionalColumns(row)).select().single())
  }
  if (error) {
    if (error.code === '23505') throw duplicateError(book)
    throw error
  }
  revalidateBookPaths()
  return data
}

export async function updateBookAction(id: string, updates: Partial<Book>) {
  await requireAdmin()
  const db = createServerClient()
  const payload: Record<string, any> = {}
  if (updates.title !== undefined) payload.title = updates.title.trim()
  if (updates.author !== undefined) payload.author = updates.author.trim()
  if (updates.price !== undefined) payload.price = updates.price
  if (updates.salePrice !== undefined) payload.sale_price = updates.salePrice
  if (updates.costPrice !== undefined) payload.cost_price = updates.costPrice
  if (updates.category !== undefined) payload.category = updates.category?.trim() ? updates.category.trim() : null
  if (updates.coverUrl !== undefined) payload.cover_url = updates.coverUrl?.trim() ? updates.coverUrl.trim() : null
  if (updates.description !== undefined) payload.description = updates.description?.trim() ? updates.description.trim() : null
  if (updates.featured !== undefined) payload.featured = updates.featured
  if (updates.stock !== undefined) payload.stock = updates.stock
  if (updates.preOrder !== undefined) payload.pre_order = updates.preOrder
  if (updates.bestSeller !== undefined) payload.best_seller = updates.bestSeller
  if (updates.isbn !== undefined) payload.isbn = updates.isbn?.trim() ? updates.isbn.trim() : null
  if (updates.status !== undefined) payload.status = updates.status === 'draft' ? 'draft' : 'published'

  let { error } = await db.from('books').update(payload).eq('id', id)
  if (error && isMissingOptionalColumn(error) && payload.status === 'draft') {
    throw new Error(DRAFT_MIGRATION_ERROR)
  }
  if (error && isMissingOptionalColumn(error)) {
    const stripped = stripOptionalColumns(payload)
    if (Object.keys(stripped).length > 0) {
      ;({ error } = await db.from('books').update(stripped).eq('id', id))
    } else {
      error = null
    }
  }
  if (error) {
    if (error.code === '23505' && updates.title && updates.author) {
      throw duplicateError({ title: updates.title, author: updates.author })
    }
    throw error
  }
  revalidateBookPaths(id)
}

export async function deleteBookAction(id: string) {
  await requireAdmin()
  const db = createServerClient()
  const { error } = await db.from('books').delete().eq('id', id)
  if (error) throw error
  revalidateBookPaths()
}

// ─── Categories ───────────────────────────────────────────────────────────────

export async function addCategoryAction(name: string) {
  await requireAdmin()
  const db = createServerClient()
  const slug = name.toLowerCase().replace(/\s+/g, '-')
  const { error } = await db.from('categories').insert({ name, slug })
  if (error) {
    if (error.code === '23505') throw new Error(`"${name}" already exists as a category.`)
    throw error
  }
  revalidatePath('/')
  revalidatePath('/catalog')
  revalidatePath('/', 'layout')
}

export async function deleteCategoryAction(id: string) {
  await requireAdmin()
  const db = createServerClient()
  const { data: cat } = await db.from('categories').select('name').eq('id', id).single()
  if (cat?.name) {
    await db.from('books').update({ category: null }).eq('category', cat.name)
  }
  const { error } = await db.from('categories').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/')
  revalidatePath('/catalog')
  revalidatePath('/', 'layout')
}

// ─── Bulk import ──────────────────────────────────────────────────────────────

export type BulkImportResult = {
  added: number
  updated: number
  skipped: number
  warning?: string
}

export type BulkDuplicateMode = 'skip' | 'update'

const MAX_BULK_ROWS = 500

function normalizeKey(title: string, author: string) {
  return `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`
}

function isValidBulkRow(book: Omit<Book, 'id'>) {
  return Boolean(
    book.title?.trim() &&
    book.author?.trim() &&
    Number.isFinite(book.price) && book.price > 0 &&
    Number.isFinite(book.stock) && book.stock >= 0
  )
}

/**
 * Bulk import with a duplicate choice:
 * - mode 'skip' (default, previous behaviour): books whose title + author
 *   already exist are left untouched and counted as skipped.
 * - mode 'update': existing books get their stock and prices updated from
 *   the import row (selling price, stock, and sale/cost price when given).
 *   Title, author, category, cover, description and status are not changed
 *   on existing books, so an import can never silently unpublish a draft.
 * Duplicates inside the file itself are counted as skipped.
 */
export async function bulkAddBooksAction(
  rows: Omit<Book, 'id'>[],
  mode: BulkDuplicateMode = 'skip'
): Promise<BulkImportResult> {
  await requireAdmin()
  const db = createServerClient()

  const capped = rows.slice(0, MAX_BULK_ROWS)
  let skipped = rows.length - capped.length

  const valid: Omit<Book, 'id'>[] = []
  for (const row of capped) {
    if (isValidBulkRow(row)) valid.push(row)
    else skipped++
  }

  // Dedupe within the file: keep the first occurrence.
  const seenInFile = new Set<string>()
  const unique: Omit<Book, 'id'>[] = []
  for (const row of valid) {
    const key = normalizeKey(row.title, row.author)
    if (seenInFile.has(key)) skipped++
    else {
      seenInFile.add(key)
      unique.push(row)
    }
  }

  // Find which rows already exist (title + author).
  const { data: existingRows, error: existingError } = await db
    .from('books')
    .select('id, title, author')
  if (existingError) throw existingError
  const existingByKey = new Map<string, string>()
  for (const r of existingRows ?? []) {
    existingByKey.set(normalizeKey(r.title ?? '', r.author ?? ''), r.id)
  }

  const toInsert: Omit<Book, 'id'>[] = []
  const toUpdate: { id: string; book: Omit<Book, 'id'> }[] = []
  for (const row of unique) {
    const existingId = existingByKey.get(normalizeKey(row.title, row.author))
    if (!existingId) toInsert.push(row)
    else if (mode === 'update') toUpdate.push({ id: existingId, book: row })
    else skipped++
  }

  // Insert new books, retrying without isbn/status if the migration has
  // not run on the live database yet.
  let added = 0
  let warning: string | undefined
  if (toInsert.length > 0) {
    const payload = toInsert.map(bookToRow)
    let { data, error } = await db.from('books').insert(payload).select('id')
    if (error && isMissingOptionalColumn(error)) {
      // Drafts must never silently publish pre-migration: hold them back.
      const publishedOnly = payload.filter(r => r.status !== 'draft')
      const heldDrafts = payload.length - publishedOnly.length
      if (heldDrafts > 0) {
        skipped += heldDrafts
        warning =
          `${heldDrafts} draft book(s) were NOT imported because drafts need the ` +
          'database update first. They were not published.'
      }
      if (publishedOnly.length > 0) {
        ;({ data, error } = await db
          .from('books')
          .insert(publishedOnly.map(stripOptionalColumns))
          .select('id'))
      } else {
        data = []
        error = null
      }
    }
    if (error) {
      // A batch failure (for example one row colliding with a book added
      // moments ago) should not lose the whole import: fall back to
      // inserting row by row and count what actually landed.
      for (const row of payload) {
        let res = await db.from('books').insert(row).select('id')
        if (res.error && isMissingOptionalColumn(res.error) && row.status === 'draft') {
          skipped++
          warning =
            'Draft book(s) were NOT imported because drafts need the database ' +
            'update first. They were not published.'
          continue
        }
        if (res.error && isMissingOptionalColumn(res.error)) {
          res = await db.from('books').insert(stripOptionalColumns(row)).select('id')
        }
        if (res.error) skipped++
        else added++
      }
    } else {
      added = data?.length ?? 0
      // Held-back drafts were already counted as skipped above.
      const held = warning ? toInsert.filter(b => b.status === 'draft').length : 0
      skipped += Math.max(0, toInsert.length - held - added)
    }
  }

  // Update stock and prices on existing books.
  let updated = 0
  for (const { id, book } of toUpdate) {
    const payload: Record<string, any> = { price: book.price, stock: book.stock }
    if (book.salePrice !== undefined) payload.sale_price = book.salePrice
    if (book.costPrice !== undefined) payload.cost_price = book.costPrice
    if (book.isbn?.trim()) payload.isbn = book.isbn.trim()
    let { error } = await db.from('books').update(payload).eq('id', id)
    if (error && isMissingOptionalColumn(error)) {
      ;({ error } = await db.from('books').update(stripOptionalColumns(payload)).eq('id', id))
    }
    if (error) skipped++
    else updated++
  }

  revalidateBookPaths()
  return { added, updated, skipped, warning }
}
