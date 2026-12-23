import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Quick Add book lookup for the admin.
 *
 * GET /api/book-lookup?q=<title or ISBN>
 *
 * Queries two fixed public catalogues (Google Books and Open Library, no API
 * key needed) and returns normalised candidates the admin can pick from.
 * Admin session required. Only the two hardcoded hosts below are ever
 * fetched, and the query is always URL-encoded, so there is no SSRF surface.
 */

type BookLookupResult = {
  title: string
  author: string
  description?: string
  coverUrl?: string
  category?: string
  isbn?: string
}

const TIMEOUT_MS = 6000
const MAX_RESULTS = 8

async function fetchJson(url: string): Promise<any> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`Upstream ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const cleaned = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return undefined
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength).trimEnd()}...` : cleaned
}

function cleanCoverUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined
  // Google Books thumbnails often come back as http; force https so the
  // cover is not blocked as mixed content.
  const https = value.replace(/^http:\/\//i, 'https://')
  return https.startsWith('https://') ? https : undefined
}

function isIsbnQuery(q: string): string | null {
  const compact = q.replace(/[-\s]/g, '').toUpperCase()
  if (/^(97[89])?\d{9}[\dX]$/.test(compact) || /^\d{13}$/.test(compact)) return compact
  return null
}

async function searchGoogleBooks(q: string, isbn: string | null): Promise<BookLookupResult[]> {
  const query = isbn ? `isbn:${isbn}` : q
  const url =
    'https://www.googleapis.com/books/v1/volumes' +
    `?q=${encodeURIComponent(query)}&maxResults=${MAX_RESULTS}&printType=books`
  const data = await fetchJson(url)
  const items: any[] = Array.isArray(data?.items) ? data.items : []
  const results: BookLookupResult[] = []
  for (const item of items) {
    const info = item?.volumeInfo ?? {}
    const title = cleanText(info.title, 200)
    if (!title) continue
    const identifiers: any[] = Array.isArray(info.industryIdentifiers) ? info.industryIdentifiers : []
    const isbn13 = identifiers.find(i => i?.type === 'ISBN_13')?.identifier
    const isbn10 = identifiers.find(i => i?.type === 'ISBN_10')?.identifier
    const categories: string[] = Array.isArray(info.categories) ? info.categories : []
    // Categories arrive like "Fiction / Christian"; keep the last, most
    // specific part as a sensible shelf name.
    const category = categories[0]
      ? cleanText(categories[0].split('/').pop(), 60)
      : undefined
    results.push({
      title,
      author: cleanText(Array.isArray(info.authors) ? info.authors.join(', ') : info.authors, 200) ?? '',
      description: cleanText(info.description, 600),
      coverUrl: cleanCoverUrl(info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail),
      category,
      isbn: cleanText(isbn13 ?? isbn10, 20),
    })
  }
  return results
}

async function searchOpenLibrary(q: string, isbn: string | null): Promise<BookLookupResult[]> {
  const query = isbn ? `isbn:${isbn}` : q
  const url =
    'https://openlibrary.org/search.json' +
    `?q=${encodeURIComponent(query)}&limit=${MAX_RESULTS}` +
    '&fields=title,author_name,cover_i,subject,isbn,first_sentence'
  const data = await fetchJson(url)
  const docs: any[] = Array.isArray(data?.docs) ? data.docs : []
  const results: BookLookupResult[] = []
  for (const doc of docs) {
    const title = cleanText(doc?.title, 200)
    if (!title) continue
    const subjects: string[] = Array.isArray(doc.subject) ? doc.subject : []
    const firstSentence = Array.isArray(doc.first_sentence)
      ? doc.first_sentence[0]
      : doc.first_sentence
    results.push({
      title,
      author: cleanText(Array.isArray(doc.author_name) ? doc.author_name.join(', ') : doc.author_name, 200) ?? '',
      description: cleanText(firstSentence, 600),
      coverUrl: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${encodeURIComponent(String(doc.cover_i))}-M.jpg`
        : undefined,
      category: subjects[0] ? cleanText(subjects[0], 60) : undefined,
      isbn: cleanText(Array.isArray(doc.isbn) ? doc.isbn[0] : doc.isbn, 20),
    })
  }
  return results
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin()
  } catch {
    return NextResponse.json({ error: 'Admin session required.' }, { status: 401 })
  }

  const q = (request.nextUrl.searchParams.get('q') ?? '').trim()
  if (q.length < 3 || q.length > 120) {
    return NextResponse.json(
      { error: 'Type at least 3 characters of a title, or a full ISBN.' },
      { status: 400 }
    )
  }

  const isbn = isIsbnQuery(q)
  const settled = await Promise.allSettled([
    searchGoogleBooks(q, isbn),
    searchOpenLibrary(q, isbn),
  ])

  const merged: BookLookupResult[] = []
  const seen = new Set<string>()
  for (const outcome of settled) {
    if (outcome.status !== 'fulfilled') continue
    for (const result of outcome.value) {
      const key = result.isbn
        ? `isbn:${result.isbn}`
        : `${result.title.toLowerCase()}|${result.author.toLowerCase()}`
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(result)
      if (merged.length >= MAX_RESULTS) break
    }
    if (merged.length >= MAX_RESULTS) break
  }

  if (merged.length === 0 && settled.every(s => s.status === 'rejected')) {
    return NextResponse.json(
      { error: 'Book lookup is unavailable right now. You can still fill the form in by hand.' },
      { status: 502 }
    )
  }

  return NextResponse.json(
    { results: merged },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
