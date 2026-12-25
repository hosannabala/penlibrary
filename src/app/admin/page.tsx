'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  addBookAction,
  addCategoryAction,
  bulkAddBooksAction,
  deleteBookAction,
  deleteCategoryAction,
  getAdminBooksAction,
  updateBookAction,
  type BulkDuplicateMode,
  type BulkImportResult,
} from '../actions/books'
import { getSettingsAction, updateAllSettingsAction } from '../actions/settings'
import { DEFAULT_SETTINGS, lowStockThreshold, type SiteSettings } from '../../lib/settings'
import { useAuth } from '../../context/AuthContext'
import type { Book, Category, ClubMeeting, Order } from '../../lib/types'
import type { BookRequest } from '../../lib/requests'
import { isAdmin } from '../../lib/admin'
import { addAdmin, checkAdminStatus, getAdmins, removeAdmin } from '../actions/admin'
import { loginAdminAction, logoutAdminAction } from '../actions/auth'
import { supabase } from '../../lib/supabase'
import {
  addGalleryItemAction,
  addMeetingAction,
  deleteGalleryItemAction,
  deleteMeetingAction,
  getAdminUsersAction,
  getAllCategoriesAction,
  getAllMeetingsAction,
  getAllOrdersAction,
  getAllRequestsAction,
  getGalleryAction,
  updateMeetingAction,
  updateOrderStatusAction,
  updateRequestStatusAction,
  type AdminUser,
} from '../actions/admin-data'
import AdminShell, { type AdminTab } from '../../components/admin/AdminShell'
import BooksSection from '../../components/admin/BooksSection'
import BookForm from '../../components/admin/BookForm'
import BulkImport from '../../components/admin/BulkImport'
import {
  AdminSelect,
  Badge,
  EmptyState,
  Field,
  Modal,
  SectionHeader,
  btnDangerQuiet,
  btnPrimary,
  btnQuiet,
  btnSecondary,
  cardCls,
  effectivePrice,
  formatNaira,
  inputCls,
  textareaCls,
} from '../../components/admin/ui'

type Toast = { id: string; type: 'success' | 'error'; message: string }

function ToastList({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:right-4 sm:w-80">
      {toasts.map(t => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex w-full items-start gap-3 rounded-none px-4 py-3 shadow-lg ${
            t.type === 'success' ? 'bg-green-700 text-white' : 'bg-red-700 text-white'
          }`}
        >
          <span className="flex-1 text-sm font-medium leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss message"
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-none text-white/70 transition-colors hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  )
}

type ConfirmState = { open: boolean; message: string; onConfirm: () => void }

function ConfirmDialog({ state, dismiss }: { state: ConfirmState; dismiss: () => void }) {
  if (!state.open) return null
  return (
    <Modal title="Are you sure?" onClose={dismiss}>
      <p className="text-sm leading-relaxed text-[#5a6478]">{state.message}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={dismiss} className={btnSecondary}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            state.onConfirm()
            dismiss()
          }}
          className="inline-flex min-h-[44px] items-center justify-center rounded-none bg-red-600 px-5 text-sm font-bold text-white transition-colors hover:bg-red-700"
        >
          Confirm
        </button>
      </div>
    </Modal>
  )
}

const INITIAL_MEETING: Partial<ClubMeeting> = {
  title: '',
  date: '',
  time: '',
  location: '',
  description: '',
  type: 'discussion',
  meetingLink: '',
  imageUrl: '',
}

/**
 * An order only counts as paid revenue once money has actually come in.
 * Pending (unpaid or abandoned) and cancelled orders are excluded, so the
 * dashboard never overstates income.
 */
function isPaidOrder(order: Order): boolean {
  if (order.status === 'cancelled') return false
  if (order.paymentStatus === 'paid') return true
  // Legacy orders confirmed before payment_status existed: an amount paid
  // on a non-pending order is the evidence, status alone is not.
  return order.status !== 'pending' && (order.amountPaid ?? 0) > 0
}

function csvCell(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv)
  a.download = filename
  a.click()
}

function downloadPdf(filename: string, title: string, head: string[], body: unknown[][]) {
  const doc = new jsPDF()
  doc.setFontSize(20)
  doc.setTextColor(240, 122, 34)
  doc.text('Pen Library Services', 14, 20)
  doc.setFontSize(15)
  doc.setTextColor(40, 40, 40)
  doc.text(title, 14, 30)
  doc.setFontSize(10)
  doc.setTextColor(100, 100, 100)
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 38)
  autoTable(doc, {
    head: [head],
    body: body as (string | number)[][],
    startY: 45,
    headStyles: { fillColor: [240, 122, 34] },
  })
  doc.save(filename)
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()

  const [adminChecking, setAdminChecking] = useState(true)
  const [isRealAdmin, setIsRealAdmin] = useState(false)
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics')

  const [toasts, setToasts] = useState<Toast[]>([])
  const addToast = (type: Toast['type'], message: string) => {
    const id = Math.random().toString(36).slice(2)
    setToasts(prev => [...prev, { id, type, message }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000)
  }
  const dismissToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id))

  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    message: '',
    onConfirm: () => {},
  })
  const showConfirm = (message: string, onConfirm: () => void) =>
    setConfirmState({ open: true, message, onConfirm })
  const dismissConfirm = () => setConfirmState(prev => ({ ...prev, open: false }))

  const [books, setBooks] = useState<Book[]>([])
  const [gallery, setGallery] = useState<{ id: string; url: string; title?: string }[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [requests, setRequests] = useState<BookRequest[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [meetings, setMeetings] = useState<ClubMeeting[]>([])
  const [loading, setLoading] = useState(true)
  const [adminList, setAdminList] = useState<any[]>([])
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [adminSaving, setAdminSaving] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)

  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const [bookFormInitial, setBookFormInitial] = useState<Partial<Book>>({})
  const [isBookFormOpen, setIsBookFormOpen] = useState(false)
  const [bookFormKey, setBookFormKey] = useState(0)
  const [isBulkOpen, setIsBulkOpen] = useState(false)

  const [newCategory, setNewCategory] = useState('')
  const [catSaving, setCatSaving] = useState(false)

  const [meetingForm, setMeetingForm] = useState<Partial<ClubMeeting>>(INITIAL_MEETING)
  const [isMeetingFormOpen, setIsMeetingFormOpen] = useState(false)
  const [editingMeeting, setEditingMeeting] = useState<ClubMeeting | null>(null)
  const [meetingSaving, setMeetingSaving] = useState(false)
  const [eventImageUploading, setEventImageUploading] = useState(false)

  const [galleryUrl, setGalleryUrl] = useState('')
  const [galleryTitle, setGalleryTitle] = useState('')
  const [gallerySaving, setGallerySaving] = useState(false)

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SETTINGS)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [userSearch, setUserSearch] = useState('')

  const [showReportMenu, setShowReportMenu] = useState(false)
  const [salesRange, setSalesRange] = useState<7 | 30>(7)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const fetchingRef = useRef(false)
  const knownOrderCountRef = useRef<number | null>(null)
  const reportMenuRef = useRef<HTMLDivElement>(null)

  // The Supabase session comes first: checkAdminStatus only answers for a
  // verified token (it returns false without one), and the same token then
  // establishes the signed admin cookie that server actions and the cover
  // upload route rely on.
  useEffect(() => {
    if (authLoading) return
    if (!user) {
      router.replace('/')
      return
    }
    async function verifyAdmin() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session?.access_token) {
          router.replace('/')
          return
        }
        const isValid = await checkAdminStatus(user!.email, session.access_token)
        if (!isValid && !isAdmin(user!.email)) {
          router.replace('/')
          return
        }
        await loginAdminAction(session.access_token)
        setIsRealAdmin(true)
      } catch {
        router.replace('/')
      } finally {
        setAdminChecking(false)
      }
    }
    verifyAdmin()
  }, [user, authLoading, router])

  useEffect(() => {
    if (!user && !authLoading) {
      logoutAdminAction().catch(() => {})
    }
  }, [user, authLoading])

  async function fetchData(silent = false) {
    if (fetchingRef.current) return
    fetchingRef.current = true
    if (!silent) setLoading(true)
    const [booksRes, galleryRes, requestsRes, categoriesRes, meetingsRes, ordersRes] =
      await Promise.allSettled([
        getAdminBooksAction(),
        getGalleryAction(),
        getAllRequestsAction(),
        getAllCategoriesAction(),
        getAllMeetingsAction(),
        getAllOrdersAction(),
      ])
    if (booksRes.status === 'fulfilled') setBooks(booksRes.value)
    else console.error('Books fetch failed:', booksRes.reason)
    if (galleryRes.status === 'fulfilled') setGallery(galleryRes.value)
    else console.error('Gallery fetch failed:', galleryRes.reason)
    if (requestsRes.status === 'fulfilled') setRequests(requestsRes.value)
    else console.error('Requests fetch failed:', requestsRes.reason)
    if (categoriesRes.status === 'fulfilled') setCategories(categoriesRes.value)
    else console.error('Categories fetch failed:', categoriesRes.reason)
    if (meetingsRes.status === 'fulfilled') setMeetings(meetingsRes.value)
    else console.error('Meetings fetch failed:', meetingsRes.reason)
    if (ordersRes.status === 'fulfilled') {
      const fresh = ordersRes.value
      if (
        silent &&
        knownOrderCountRef.current !== null &&
        fresh.length > knownOrderCountRef.current
      ) {
        addToast('success', 'New order received. Open Orders to see it.')
      }
      knownOrderCountRef.current = fresh.length
      setOrders(fresh)
    } else console.error('Orders fetch failed:', ordersRes.reason)
    const anyFailed = [booksRes, galleryRes, requestsRes, categoriesRes, meetingsRes, ordersRes].some(
      r => r.status === 'rejected'
    )
    if (anyFailed && !silent) addToast('error', 'Some sections failed to load. Tap Refresh to try again.')
    if (!anyFailed) setLastUpdated(new Date())
    fetchingRef.current = false
    if (!silent) setLoading(false)
  }

  async function refreshBooks() {
    try {
      setBooks(await getAdminBooksAction())
    } catch {
      // Keep the current list; the next full refresh will surface the problem.
    }
  }

  async function refreshCategories() {
    try {
      setCategories(await getAllCategoriesAction())
    } catch {
      // Keep the current list.
    }
  }

  useEffect(() => {
    if (isRealAdmin) {
      fetchData()
      getSettingsAction().then(setSiteSettings).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealAdmin])

  // Auto-refresh every 30s while admin is open. Silent (no loading flash),
  // paused when the tab is hidden, and skipped while any form/modal/confirm
  // is open so in-progress edits are never disturbed. It only replaces the
  // data lists/stats; settings, users and admin forms are untouched.
  const modalOpenRef = useRef(false)
  modalOpenRef.current =
    isBookFormOpen || isBulkOpen || isMeetingFormOpen || confirmState.open
  useEffect(() => {
    if (!isRealAdmin) return
    const id = setInterval(() => {
      if (document.hidden || modalOpenRef.current) return
      fetchData(true)
    }, 30000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealAdmin])

  useEffect(() => {
    if (activeTab === 'admins') fetchAdmins()
    if (activeTab === 'settings') {
      setSettingsLoaded(false)
      getSettingsAction()
        .then(s => {
          setSiteSettings(s)
          setSettingsLoaded(true)
        })
        .catch(() =>
          addToast('error', 'Could not load store settings. Saving is locked so live details are not overwritten.')
        )
    }
    if (activeTab === 'users') {
      setUsersLoading(true)
      getAdminUsersAction()
        .then(setAdminUsers)
        .catch(() => {})
        .finally(() => setUsersLoading(false))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (reportMenuRef.current && !reportMenuRef.current.contains(e.target as Node)) {
        setShowReportMenu(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  async function fetchAdmins() {
    try {
      const data = await getAdmins()
      const all = [
        ...data.legacyAdmins,
        ...data.firestoreAdmins.map((a: any) => ({ ...a, type: a.type ?? 'delegated' })),
      ]
      setAdminList(Array.from(new Map(all.map((a: any) => [a.email, a])).values()))
    } catch {
      addToast('error', 'Could not load the admin list.')
    }
  }

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault()
    if (!newAdminEmail.trim()) return
    setAdminSaving(true)
    try {
      const res = await addAdmin(newAdminEmail.trim(), user?.email || 'unknown')
      addToast(res.success ? 'success' : 'error', res.message)
      if (res.success) {
        setNewAdminEmail('')
        fetchAdmins()
      }
    } catch {
      addToast('error', 'Failed to add admin.')
    } finally {
      setAdminSaving(false)
    }
  }

  function handleRemoveAdmin(email: string) {
    showConfirm(`Remove ${email} from admins? They will lose dashboard access.`, async () => {
      try {
        const res = await removeAdmin(email)
        addToast(res.success ? 'success' : 'error', res.success ? 'Admin removed.' : res.message)
        if (res.success) fetchAdmins()
      } catch {
        addToast('error', 'Failed to remove admin.')
      }
    })
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault()
    if (!settingsLoaded) {
      addToast('error', 'Settings have not loaded yet. Saving is locked to protect live store details.')
      return
    }
    setSettingsSaving(true)
    try {
      await updateAllSettingsAction(siteSettings)
      addToast('success', 'Settings saved. Changes are live across the site.')
    } catch {
      addToast('error', 'Failed to save settings.')
    } finally {
      setSettingsSaving(false)
    }
  }

  function openAddBook() {
    setEditingBook(null)
    setBookFormInitial({})
    setBookFormKey(k => k + 1)
    setIsBookFormOpen(true)
  }

  function openEditBook(book: Book) {
    setEditingBook(book)
    setBookFormInitial(book)
    setBookFormKey(k => k + 1)
    setIsBookFormOpen(true)
  }

  async function handleSaveBook(book: Omit<Book, 'id'>): Promise<boolean> {
    try {
      // A category from Quick Add or added inline may not exist yet.
      if (
        book.category &&
        !categories.some(c => c.name.toLowerCase() === book.category.toLowerCase())
      ) {
        try {
          await addCategoryAction(book.category)
          await refreshCategories()
        } catch {
          // It may have been created a moment ago. The book still saves
          // because the category is stored as text on the book.
        }
      }
      if (editingBook) {
        await updateBookAction(editingBook.id, book)
        addToast(
          'success',
          book.status === 'draft'
            ? `"${book.title}" saved as a draft.`
            : `"${book.title}" updated and published.`
        )
      } else {
        await addBookAction(book)
        addToast(
          'success',
          book.status === 'draft'
            ? `"${book.title}" saved as a draft.`
            : `"${book.title}" added and published.`
        )
      }
      setIsBookFormOpen(false)
      setEditingBook(null)
      await refreshBooks()
      return true
    } catch (error: any) {
      addToast('error', error?.message || 'Failed to save the book.')
      return false
    }
  }

  async function handleUpdateExistingBook(existing: Book, fields: Partial<Book>): Promise<boolean> {
    try {
      await updateBookAction(existing.id, fields)
      addToast('success', `"${existing.title}" updated with the new stock and price.`)
      setIsBookFormOpen(false)
      setEditingBook(null)
      await refreshBooks()
      return true
    } catch (error: any) {
      addToast('error', error?.message || 'Failed to update the existing book.')
      return false
    }
  }

  function handleDeleteBook(book: Book) {
    showConfirm(`Delete "${book.title}" from inventory? This cannot be undone.`, async () => {
      setActionId(book.id)
      try {
        await deleteBookAction(book.id)
        addToast('success', `"${book.title}" deleted.`)
        await refreshBooks()
      } catch {
        addToast('error', 'Failed to delete the book.')
      } finally {
        setActionId(null)
      }
    })
  }

  async function handleQuickToggle(book: Book, field: 'featured' | 'preOrder' | 'bestSeller') {
    const newVal = !book[field]
    setBooks(prev => prev.map(b => (b.id === book.id ? { ...b, [field]: newVal } : b)))
    try {
      await updateBookAction(book.id, { [field]: newVal })
    } catch {
      setBooks(prev => prev.map(b => (b.id === book.id ? { ...b, [field]: book[field] } : b)))
      addToast('error', 'Failed to update the book tag.')
    }
  }

  async function handleBulkImport(
    rows: Omit<Book, 'id'>[],
    mode: BulkDuplicateMode
  ): Promise<BulkImportResult> {
    const result = await bulkAddBooksAction(rows, mode)
    await refreshBooks()
    return result
  }

  async function handleAddCategoryByName(name: string): Promise<boolean> {
    try {
      await addCategoryAction(name)
      addToast('success', `Category "${name}" added.`)
      await refreshCategories()
      return true
    } catch (error: any) {
      addToast('error', error?.message || 'Failed to add the category.')
      return false
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault()
    if (!newCategory.trim()) return
    setCatSaving(true)
    try {
      if (await handleAddCategoryByName(newCategory.trim())) setNewCategory('')
    } finally {
      setCatSaving(false)
    }
  }

  function handleDeleteCategory(id: string, name: string) {
    showConfirm(
      `Delete category "${name}"? Books in this category will have their category cleared.`,
      async () => {
        try {
          await deleteCategoryAction(id)
          addToast('success', `Category "${name}" deleted.`)
          await refreshCategories()
          await refreshBooks()
        } catch {
          addToast('error', 'Failed to delete the category.')
        }
      }
    )
  }

  async function handleEventImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setEventImageUploading(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/upload', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Event image upload failed.')
      setMeetingForm(f => ({ ...f, imageUrl: data.url }))
      addToast('success', 'Event image uploaded.')
    } catch (error: any) {
      addToast('error', error?.message || 'Failed to upload the event image.')
    } finally {
      setEventImageUploading(false)
    }
  }

  async function handleSaveMeeting(e: React.FormEvent) {
    e.preventDefault()
    setMeetingSaving(true)
    try {
      if (editingMeeting) {
        await updateMeetingAction(editingMeeting.id, meetingForm)
        addToast('success', 'Event updated.')
      } else {
        await addMeetingAction(meetingForm as Omit<ClubMeeting, 'id'>)
        addToast('success', 'Event scheduled.')
      }
      setIsMeetingFormOpen(false)
      setEditingMeeting(null)
      setMeetingForm(INITIAL_MEETING)
      setMeetings(await getAllMeetingsAction())
    } catch (error: any) {
      addToast('error', error?.message || 'Failed to save the event.')
    } finally {
      setMeetingSaving(false)
    }
  }

  function handleDeleteMeeting(meeting: ClubMeeting) {
    showConfirm(`Cancel the event "${meeting.title}"?`, async () => {
      setActionId(meeting.id)
      try {
        await deleteMeetingAction(meeting.id)
        addToast('success', 'Event cancelled.')
        setMeetings(await getAllMeetingsAction())
      } catch {
        addToast('error', 'Failed to cancel the event.')
      } finally {
        setActionId(null)
      }
    })
  }

  async function handleAddGallery(e: React.FormEvent) {
    e.preventDefault()
    if (!galleryUrl.trim()) return
    setGallerySaving(true)
    try {
      await addGalleryItemAction(galleryUrl.trim(), galleryTitle.trim() || undefined)
      addToast('success', 'Image added to the gallery.')
      setGalleryUrl('')
      setGalleryTitle('')
      setGallery(await getGalleryAction())
    } catch {
      addToast('error', 'Failed to add the image.')
    } finally {
      setGallerySaving(false)
    }
  }

  function handleDeleteGallery(id: string) {
    showConfirm('Remove this image from the gallery?', async () => {
      setActionId(id)
      try {
        await deleteGalleryItemAction(id)
        addToast('success', 'Image removed.')
        setGallery(await getGalleryAction())
      } catch {
        addToast('error', 'Failed to remove the image.')
      } finally {
        setActionId(null)
      }
    })
  }

  async function handleOrderStatus(order: Order, status: Order['status']) {
    setActionId(order.id)
    try {
      await updateOrderStatusAction(order.id, status)
      addToast('success', `Order #${order.id.slice(0, 8).toUpperCase()} marked as ${status}.`)
      setOrders(await getAllOrdersAction())
    } catch {
      addToast('error', 'Failed to update the order.')
    } finally {
      setActionId(null)
    }
  }

  async function handleRequestStatus(id: string, status: BookRequest['status']) {
    setActionId(id)
    try {
      await updateRequestStatusAction(id, status)
      addToast('success', `Request marked as ${status}.`)
      setRequests(await getAllRequestsAction())
    } catch {
      addToast('error', 'Failed to update the request.')
    } finally {
      setActionId(null)
    }
  }

  // Stats: paid revenue excludes pending and cancelled orders.
  const paidOrders = orders.filter(isPaidOrder)
  const paidRevenue = paidOrders.reduce((acc, o) => acc + o.total, 0)
  const pendingOrderCount = orders.filter(o => o.status === 'pending').length
  const inventoryValue = books.reduce((acc, b) => acc + effectivePrice(b) * b.stock, 0)
  const totalStock = books.reduce((acc, b) => acc + b.stock, 0)
  const lowStockLimit = lowStockThreshold(siteSettings)
  const lowStockBooks = books.filter(b => b.stock > 0 && b.stock <= lowStockLimit)
  const outOfStockBooks = books.filter(b => b.stock === 0)
  const lowStockCount = lowStockBooks.length
  // Inventory money forecast. Books without a cost price are never treated
  // as free: profit and profit percentage cover only books with a cost,
  // and the dashboard warns that the forecast is incomplete.
  const inventoryRows = books.map(b => {
    const sellingTotal = effectivePrice(b) * b.stock
    const hasCost = typeof b.costPrice === 'number' && b.costPrice > 0
    const moneySpent = hasCost ? b.costPrice! * b.stock : null
    const profit = moneySpent == null ? null : sellingTotal - moneySpent
    return {
      book: b,
      sellingTotal,
      moneySpent,
      profit,
      profitPct: profit == null || sellingTotal === 0 ? null : (profit / sellingTotal) * 100,
    }
  })
  const knownCostRows = inventoryRows.filter(r => r.moneySpent != null)
  const missingCostRows = inventoryRows.filter(r => r.moneySpent == null && r.book.stock > 0)
  const moneySpentOnStock = knownCostRows.reduce((acc, r) => acc + (r.moneySpent ?? 0), 0)
  const knownSellingTotal = knownCostRows.reduce((acc, r) => acc + r.sellingTotal, 0)
  const profitIfAllStockSells = knownSellingTotal - moneySpentOnStock
  const profitPercentage = knownSellingTotal > 0 ? (profitIfAllStockSells / knownSellingTotal) * 100 : null
  const stockedRows = inventoryRows.filter(r => r.book.stock > 0)
  const knownCostStockedCount = stockedRows.filter(r => r.moneySpent != null).length
  const hasAnyCost = knownCostStockedCount > 0
  const hasAllCosts = stockedRows.length > 0 && missingCostRows.length === 0
  const costCoverageText = `For ${knownCostStockedCount} of ${stockedRows.length} titles with stock`
  const moneyNumberCls = 'mt-2 min-w-0 whitespace-nowrap text-[clamp(0.95rem,4.6vw,1.5rem)] font-bold leading-tight'
  const moneyTextCls = 'mt-2 min-w-0 text-lg font-bold leading-tight sm:text-2xl'
  const pendingRequests = requests.filter(r => r.status === 'pending').length
  const draftCount = books.filter(b => b.status === 'draft').length

  // Paid revenue by calendar day over the last 7 or 30 days. Days with no
  // paid sales stay in the chart at zero so quiet days are visible.
  const salesByDay = (() => {
    const dayKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const totals = new Map<string, number>()
    for (const order of paidOrders) {
      if (!order.createdAt) continue
      const key = dayKey(new Date(order.createdAt))
      totals.set(key, (totals.get(key) ?? 0) + order.total)
    }
    const days: { date: string; total: number }[] = []
    for (let i = salesRange - 1; i >= 0; i--) {
      const day = new Date()
      day.setDate(day.getDate() - i)
      days.push({
        date: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        total: totals.get(dayKey(day)) ?? 0,
      })
    }
    return days
  })()
  const salesInRange = salesByDay.reduce((acc, d) => acc + d.total, 0)

  const topSelling = (() => {
    const stats = new Map<string, { title: string; sold: number; stock: number }>()
    for (const order of paidOrders) {
      for (const item of order.items) {
        const entry = stats.get(item.book.id) ?? {
          title: item.book.title,
          sold: 0,
          stock: item.book.stock,
        }
        entry.sold += item.quantity
        stats.set(item.book.id, entry)
      }
    }
    return Array.from(stats.values()).sort((a, b) => b.sold - a.sold)
  })()

  const mostRequested = (() => {
    const stats = new Map<string, number>()
    for (const req of requests) {
      const key = `${req.bookTitle} by ${req.author}`
      stats.set(key, (stats.get(key) ?? 0) + 1)
    }
    return Array.from(stats.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
  })()

  const inventoryCsv = () =>
    downloadCsv(
      'inventory_report.csv',
      ['Title', 'Author', 'ISBN', 'Status', 'Price', 'Sale price', 'Effective price', 'Stock', 'Category', 'Cost price', 'Money spent on stock', 'If all stock sells', 'Profit if all stock sells', 'Profit percentage'],
      [
        ...inventoryRows.map(({ book: b, sellingTotal, moneySpent, profit, profitPct }) => [
          b.title,
          b.author,
          b.isbn ?? '',
          b.status === 'draft' ? 'draft' : 'published',
          b.price,
          b.salePrice ?? '',
          effectivePrice(b),
          b.stock,
          b.category,
          b.costPrice ?? 'Not entered',
          moneySpent ?? 'Not entered',
          sellingTotal,
          profit ?? 'Cost price not entered',
          profitPct == null ? 'Cost price not entered' : `${profitPct.toFixed(1)}%`,
        ]),
        [
          hasAnyCost && !hasAllCosts ? `TOTAL (cost known for ${knownCostStockedCount} of ${stockedRows.length} titles)` : 'TOTAL',
          '', '', '', '', '', '', totalStock, '', '',
          hasAnyCost ? moneySpentOnStock : 'Not added yet',
          inventoryValue,
          hasAnyCost ? profitIfAllStockSells : 'Not known yet',
          profitPercentage == null ? 'Not known yet' : `${profitPercentage.toFixed(1)}%`,
        ],
      ]
    )
  const inventoryPdf = () =>
    downloadPdf(
      'inventory_report.pdf',
      'Inventory Report',
      ['Title', 'Stock', 'Money spent', 'If all sells', 'Profit', 'Profit %'],
      [
        ...inventoryRows.map(({ book: b, sellingTotal, moneySpent, profit, profitPct }) => [
          b.title,
          b.stock,
          moneySpent == null ? 'Cost not entered' : formatNaira(moneySpent),
          formatNaira(sellingTotal),
          profit == null ? 'Cost not entered' : formatNaira(profit),
          profitPct == null ? '-' : `${profitPct.toFixed(1)}%`,
        ]),
        [
          hasAnyCost && !hasAllCosts ? `TOTAL (cost known for ${knownCostStockedCount} of ${stockedRows.length} titles)` : 'TOTAL',
          totalStock,
          hasAnyCost ? formatNaira(moneySpentOnStock) : 'Not added yet',
          formatNaira(inventoryValue),
          hasAnyCost ? formatNaira(profitIfAllStockSells) : 'Not known yet',
          profitPercentage == null ? 'Not known yet' : `${profitPercentage.toFixed(1)}%`,
        ],
      ]
    )


  const rangeStart = new Date(); rangeStart.setHours(0,0,0,0); rangeStart.setDate(rangeStart.getDate() - (salesRange - 1))
  const paidInRange = paidOrders.filter(o => o.createdAt && new Date(o.createdAt) >= rangeStart)
  const avgOrder = paidInRange.length ? salesInRange / paidInRange.length : 0
  const bestDay = salesByDay.reduce((best, d) => (d.total > best.total ? d : best), salesByDay[0] ?? { date: '', total: 0 })
  const topInRange = (() => { const m = new Map<string, number>(); for (const o of paidInRange) for (const i of o.items) m.set(i.book.title, (m.get(i.book.title) ?? 0) + i.quantity); return Array.from(m.entries()).sort((a,b)=>b[1]-a[1]).slice(0,3) })()
  const needsAttention = [
    ...books.filter(b => b.preOrder && b.stock === 0).map(b => ({ id: b.id, text: <><strong className="text-[#1e3777]">{b.title}</strong><span className="text-[#5a6478]"> is on pre-order, no stock yet.</span></> })),
    ...lowStockBooks.slice().sort((a,b)=>a.stock-b.stock).map(b => ({ id: b.id, text: <><strong className="text-[#1e3777]">{b.title}</strong><span className="text-[#5a6478]"> has only {b.stock} {b.stock===1?'copy':'copies'} left.</span></> })),
    ...outOfStockBooks.filter(b=>!b.preOrder).map(b => ({ id: b.id, text: <><strong className="text-[#1e3777]">{b.title}</strong><span className="text-[#5a6478]"> is out of stock.</span></> })),
  ].slice(0, 5)
  const recentOrders = orders.slice(0, 5)
  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.' })()

  const reportActions: { group: string; label: string; run: () => void }[] = [
    { group: 'Inventory', label: 'Inventory (CSV)', run: inventoryCsv },
    { group: 'Inventory', label: 'Inventory (PDF)', run: inventoryPdf },
    {
      group: 'Sales',
      label: 'Sales report (CSV)',
      run: () =>
        downloadCsv(
          'sales_report.csv',
          ['Book title', 'Total sold', 'Stock at time of sale'],
          topSelling.map(b => [b.title, b.sold, b.stock])
        ),
    },
    {
      group: 'Sales',
      label: 'Sales report (PDF)',
      run: () =>
        downloadPdf(
          'sales_report.pdf',
          'Sales Report (paid orders)',
          ['Book title', 'Total sold', 'Stock at time of sale'],
          topSelling.map(b => [b.title, b.sold, b.stock])
        ),
    },
    {
      group: 'Requests',
      label: 'Requests (CSV)',
      run: () => downloadCsv('requests_report.csv', ['Book title', 'Request count'], mostRequested),
    },
    {
      group: 'Requests',
      label: 'Requests (PDF)',
      run: () =>
        downloadPdf('requests_report.pdf', 'Requests Report', ['Book title', 'Request count'], mostRequested),
    },
  ]

  if (authLoading || adminChecking) {
    return (
      <div className="pl-admin-shell flex min-h-screen items-center justify-center bg-[#f7f1e6] px-4">
        <div className="text-center">
          <p className="text-lg font-bold text-[#1e3777]">Verifying access...</p>
          <p className="mt-1 text-sm text-[#5a6478]">Please wait</p>
        </div>
      </div>
    )
  }
  if (!user || !isRealAdmin) return null

  const statusTone: Record<string, 'amber' | 'blue' | 'purple' | 'green' | 'red' | 'neutral'> = {
    pending: 'amber',
    processing: 'blue',
    shipped: 'purple',
    delivered: 'green',
    cancelled: 'red',
    fulfilled: 'green',
  }

  const filteredUsers = adminUsers.filter(u => {
    const q = userSearch.trim().toLowerCase()
    return !q || u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)
  })

  return (
    <AdminShell
      active={activeTab}
      onNavigate={setActiveTab}
      email={user.email ?? ''}
      loading={loading}
      onRefresh={() => fetchData()}
      counts={{
        orders: orders.filter(o => o.status === 'pending' || o.status === 'processing').length,
        requests: requests.filter(r => r.status === 'pending').length,
      }}
      lastUpdated={lastUpdated}
    >
      <ToastList toasts={toasts} dismiss={dismissToast} />
      <ConfirmDialog state={confirmState} dismiss={dismissConfirm} />

      {activeTab === 'analytics' && (
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="pt-2 text-center">
            <h2 className="font-serif text-4xl font-bold text-[#1e3777] sm:text-5xl">{greeting}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-[#5a6478]">Here is Pen Library at a glance. Only what needs your eye, nothing more.</p>
            <div className="relative mt-4 inline-block text-left" ref={reportMenuRef}>
              <button type="button" onClick={() => setShowReportMenu(v => !v)} aria-expanded={showReportMenu} className={btnSecondary}>
                Download reports
                <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${showReportMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              {showReportMenu && (
                <div className="absolute left-1/2 top-full z-20 mt-2 w-60 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-none border border-[#e3d9c6] bg-[#ffffff] py-2 shadow-xl">
                  {['Inventory', 'Sales', 'Requests'].map(group => (
                    <div key={group}>
                      <p className="px-4 pb-1 pt-2 text-xs font-bold uppercase tracking-widest text-[#8a93a5]">{group}</p>
                      {reportActions.filter(r => r.group === group).map(report => (
                        <button key={report.label} type="button" onClick={() => { report.run(); setShowReportMenu(false) }} className="flex min-h-[44px] w-full items-center px-4 text-left text-sm text-[#1e3777] transition-colors hover:bg-[#f7f1e6]">{report.label}</button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <div className="space-y-5" aria-live="polite" aria-label="Loading dashboard">
              <div className="grid grid-cols-2 gap-4">{[0,1,2,3].map(i => <div key={i} className="h-36 animate-pulse rounded-none border border-[#e3d9c6] bg-[#ffffff]" />)}</div>
              <div className="h-64 animate-pulse rounded-none border border-[#e3d9c6] bg-[#ffffff]" />
              <p className="text-center text-sm text-[#5a6478]">Loading your store numbers…</p>
            </div>
          ) : (<>
          <div className="grid auto-rows-fr grid-cols-2 gap-4">
            <div className="flex h-full flex-col rounded-none bg-[#1e3777] p-5 text-center sm:p-6">
              <p className="flex min-h-8 items-start justify-center text-xs font-bold uppercase leading-4 tracking-[0.18em] text-[#b9c6e4]">Paid revenue</p>
              <p className="mt-3 flex min-h-10 items-center justify-center leading-none whitespace-nowrap text-2xl font-extrabold text-white sm:text-3xl">{formatNaira(paidRevenue)}</p>
              <p className="mt-auto pt-2 text-sm leading-snug text-[#b9c6e4]">{paidOrders.length ? `${paidOrders.length} paid order${paidOrders.length===1?'':'s'}` : 'No paid orders yet'}</p>
            </div>
            <div className={`${cardCls} flex h-full flex-col p-5 text-center sm:p-6`}>
              <p className="flex min-h-8 items-start justify-center text-xs font-bold uppercase leading-4 tracking-[0.18em] text-[#5a6478]">If all stock sells</p>
              <p className="mt-3 flex min-h-10 items-center justify-center leading-none whitespace-nowrap text-[clamp(1.15rem,5vw,1.875rem)] font-extrabold text-[#1e3777]">{formatNaira(inventoryValue)}</p>
              <p className="mt-auto pt-2 text-sm leading-snug text-[#5a6478]">Value of the books on the shelf</p>
            </div>
            <div className={`${cardCls} flex h-full flex-col p-5 text-center sm:p-6`}>
              <p className="flex min-h-8 items-start justify-center text-xs font-bold uppercase leading-4 tracking-[0.18em] text-[#5a6478]">Money spent</p>
              <p className="mt-3 flex min-h-10 items-center justify-center text-xl font-extrabold leading-none text-[#1e3777] sm:text-2xl">{hasAnyCost ? formatNaira(moneySpentOnStock) : 'Not added yet'}</p>
              <p className="mt-auto pt-2 text-sm leading-snug text-[#5a6478]">{hasAnyCost ? costCoverageText : 'Add cost prices below'}</p>
            </div>
            <div className={`${cardCls} flex h-full flex-col p-5 text-center sm:p-6`}>
              <p className="flex min-h-8 items-start justify-center text-xs font-bold uppercase leading-4 tracking-[0.18em] text-[#5a6478]">Profit</p>
              <p className="mt-3 flex min-h-10 items-center justify-center text-xl font-extrabold leading-none text-[#1e3777] sm:text-2xl">{hasAnyCost ? formatNaira(profitIfAllStockSells) : 'Not known yet'}</p>
              <p className="mt-auto pt-2 text-sm leading-snug text-[#5a6478]">{hasAnyCost ? 'Before fees and delivery' : 'Shows once costs are in'}</p>
            </div>
          </div>

          <section className={`${cardCls} p-5 sm:p-7`}>
            <h3 className="text-center font-serif text-3xl font-bold text-[#1e3777]">Sales</h3>
            <p className="mt-2 text-center text-sm text-[#5a6478]">Revenue by day, from paid orders only.</p>
            <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-none border border-[#e3d9c6]" role="group" aria-label="Sales chart range">
              {([7, 30] as const).map(range => (
                <button key={range} type="button" aria-pressed={salesRange === range} onClick={() => setSalesRange(range)} className={`min-h-[52px] text-sm font-bold transition-colors ${salesRange === range ? 'bg-[#1e3777] text-white' : 'bg-[#f7f1e6] text-[#5a6478] hover:text-[#1e3777]'}`}>Last {range} days</button>
              ))}
            </div>
            <div className="mt-6 grid auto-rows-fr grid-cols-3 gap-2 text-center [&>div]:flex [&>div]:h-full [&>div]:min-w-0 [&>div]:flex-col">
              <div><p className="flex min-h-8 items-start justify-center text-[11px] font-bold uppercase leading-4 tracking-[0.16em] text-[#5a6478]">Paid revenue</p><p className="mt-2 flex min-h-8 items-center justify-center whitespace-nowrap text-[clamp(0.95rem,4.5vw,1.5rem)] font-extrabold leading-none text-[#1e3777]">{formatNaira(salesInRange)}</p></div>
              <div><p className="flex min-h-8 items-start justify-center text-[11px] font-bold uppercase leading-4 tracking-[0.16em] text-[#5a6478]">Orders</p><p className="mt-2 flex min-h-8 items-center justify-center text-lg font-extrabold leading-none text-[#1e3777] sm:text-2xl">{paidInRange.length}</p></div>
              <div><p className="flex min-h-8 items-start justify-center text-[11px] font-bold uppercase leading-4 tracking-[0.16em] text-[#5a6478]">Average order</p><p className="mt-2 flex min-h-8 items-center justify-center whitespace-nowrap text-[clamp(0.95rem,4.5vw,1.5rem)] font-extrabold leading-none text-[#1e3777]">{formatNaira(avgOrder)}</p></div>
            </div>
            <div className="mt-4 h-56">
              {salesInRange === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <p className="font-serif text-2xl italic text-[#1e3777]">No paid sales yet.</p>
                  <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#5a6478]">When a customer pays, the sale will appear here by day.</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={salesByDay}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3d9c6" />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#5a6478', fontSize: 11 }} dy={8} interval={salesRange === 30 ? 4 : 0} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#5a6478', fontSize: 11 }} tickFormatter={(v: number) => `₦${Math.round(v / 1000)}k`} width={48} />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} contentStyle={{ borderRadius: 0, border: '1px solid #e3d9c6', background: '#ffffff', color: '#1e3777' }} formatter={(v: any) => [formatNaira(Number(v)), 'Paid sales']} />
                    <Bar dataKey="total" fill="#d9e2f2" radius={[0, 0, 0, 0]} barSize={salesRange === 30 ? 12 : 34} />
                    <Line type="monotone" dataKey="total" stroke="#1e3777" strokeWidth={2} dot={{ r: 3, fill: '#f07a22', stroke: '#f07a22' }} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
            {salesInRange > 0 && <p className="mt-2 text-center text-sm leading-relaxed text-[#5a6478]">{formatNaira(salesInRange)} from {paidInRange.length} paid order{paidInRange.length===1?'':'s'} in the last {salesRange} days. Best day: {bestDay.date} at {formatNaira(bestDay.total)}.</p>}
            <div className="mt-6 border-t border-[#e3d9c6] pt-5">
              <h4 className="text-center text-base font-bold text-[#1e3777]">Top books</h4>
              {topInRange.length === 0 ? <p className="mt-3 text-center text-sm text-[#5a6478]">No paid sales in this period yet.</p> : (
                <ul className="mt-4 space-y-4">{topInRange.map(([title, copies]) => (
                  <li key={title}>
                    <div className="flex items-baseline justify-between gap-4"><span className="min-w-0 text-sm font-semibold text-[#1e3777]">{title}</span><span className="shrink-0 text-sm text-[#5a6478]">{copies} {copies===1?'copy':'copies'}</span></div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-none bg-[#efe9db]"><div className="h-full rounded-none bg-terracotta" style={{ width: `${Math.max(8, (copies / topInRange[0][1]) * 100)}%` }} /></div>
                  </li>))}</ul>
              )}
              <p className="mt-5 text-center text-sm text-[#5a6478]"><strong className="text-[#1e3777]">Paid orders only.</strong> Unpaid or failed payments never count towards revenue.</p>
            </div>
          </section>

          {missingCostRows.length > 0 && (
            <section className={`${cardCls} p-5 sm:p-7`}>
              <h3 className="text-center font-serif text-3xl font-bold text-[#1e3777]">Add cost prices</h3>
              <p className="mx-auto mt-2 max-w-md text-center text-sm leading-relaxed text-[#5a6478]">{missingCostRows.length} book{missingCostRows.length===1?'':'s'} need a cost price before profit can show. Start with these five.</p>
              <ul className="mt-4 divide-y divide-[#e3d9c6]">
                {missingCostRows.slice(0, 5).map(({ book }) => (
                  <li key={book.id} className="flex items-center gap-4 py-4">
                    {book.coverUrl ? <img /* eslint-disable-line @next/next/no-img-element */ src={book.coverUrl} alt="" className="aspect-[2/3] w-11 shrink-0 rounded-none border border-[#e3d9c6] object-cover" loading="lazy" /> : <div className="flex aspect-[2/3] w-11 shrink-0 items-center justify-center rounded-none bg-[#efe9db] px-1 text-center text-[9px] font-bold text-[#5a6478]">{book.title}</div>}
                    <div className="min-w-0 flex-1"><p className="text-base font-bold leading-snug text-[#1e3777]">{book.title}</p><p className="mt-1 text-sm text-[#5a6478]">Sells for {formatNaira(effectivePrice(book))}</p></div>
                    <button type="button" onClick={() => openEditBook(book)} className="min-h-[48px] shrink-0 rounded-none border border-[#1e3777] px-4 text-sm font-semibold text-[#1e3777] transition-colors hover:bg-[#f7f1e6] sm:px-6">Add cost</button>
                  </li>
                ))}
              </ul>
              {missingCostRows.length > 5 && <button type="button" onClick={() => setActiveTab('books')} className="mt-2 min-h-[48px] w-full rounded-none border border-[#1e3777] text-sm font-semibold text-[#1e3777] transition-colors hover:bg-[#f7f1e6]">See all {missingCostRows.length} books in Books</button>}
            </section>
          )}

          <section className={`${cardCls} p-5 sm:p-7`}>
            <h3 className="text-center font-serif text-3xl font-bold text-[#1e3777]">Needs attention</h3>
            {needsAttention.length === 0 ? <p className="mt-4 text-center text-sm text-[#5a6478]">Nothing needs attention right now. Stock levels look healthy.</p> : (
              <ul className="mt-3 divide-y divide-[#e3d9c6]">{needsAttention.map(item => (
                <li key={item.id} className="flex items-start gap-3 py-4"><span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-terracotta" /><p className="text-base leading-relaxed">{item.text}</p></li>
              ))}</ul>
            )}
            {(pendingRequests > 0 || pendingOrderCount > 0) && <p className="mt-3 text-center text-sm text-[#5a6478]">{pendingOrderCount} pending order{pendingOrderCount===1?'':'s'} · {pendingRequests} book request{pendingRequests===1?'':'s'} waiting</p>}
          </section>

          <section className={`${cardCls} p-5 text-center sm:p-7`}>
            <h3 className="font-serif text-3xl font-bold text-[#1e3777]">Recent orders</h3>
            {recentOrders.length === 0 ? (<>
              <p className="mt-4 font-serif text-2xl italic text-[#1e3777]">No orders yet.</p>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#5a6478]">When a customer pays, the order will appear here with their name, books and delivery choice.</p>
            </>) : (
              <ul className="mt-4 divide-y divide-[#e3d9c6] text-left">{recentOrders.map(order => (
                <li key={order.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-bold text-[#1e3777]">{order.customerName || 'Customer'}{order.isGift ? ' · Gift' : ''}</p><p className="mt-0.5 truncate text-xs text-[#5a6478]">{order.items.map(i => i.book.title).join(', ')}</p></div>
                  <div className="shrink-0 text-right"><p className="text-sm font-bold text-[#1e3777]">{formatNaira(order.total)}</p><p className="text-xs capitalize text-[#5a6478]">{order.status}</p></div>
                </li>))}</ul>
            )}
            <button type="button" onClick={() => setActiveTab('orders')} className="mt-5 min-h-[52px] w-full rounded-none border border-[#1e3777] text-sm font-semibold text-[#1e3777] transition-colors hover:bg-[#f7f1e6]">View orders</button>
          </section>
          </>)}
        </div>
      )}

      {activeTab === 'books' && (
        <BooksSection
          books={books}
          loading={loading}
          actionId={actionId}
          onAdd={openAddBook}
          onBulkImport={() => setIsBulkOpen(true)}
          onEdit={openEditBook}
          onDelete={handleDeleteBook}
          onToggleTag={handleQuickToggle}
          onDownloadCsv={inventoryCsv}
          onDownloadPdf={inventoryPdf}
          lowStockThreshold={lowStockLimit}
        />
      )}

      {activeTab === 'orders' && (
        <div className="space-y-4">
          <SectionHeader
            title="Orders"
            subtitle={`${orders.length} order${orders.length === 1 ? '' : 's'} · ${paidOrders.length} paid · ${pendingOrderCount} pending`}
          />
          {loading ? (
            <EmptyState>Loading orders...</EmptyState>
          ) : orders.length === 0 ? (
            <EmptyState>No orders yet. Orders appear here when customers check out.</EmptyState>
          ) : (
            <ul className="space-y-4">
              {orders.map(order => (
                <li key={order.id} className={`${cardCls} p-4 sm:p-5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#5a6478]">
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                        <Badge tone={statusTone[order.status] ?? 'neutral'}>{order.status}</Badge>
                        {order.paymentStatus === 'paid' && <Badge tone="green">Paid</Badge>}
                        {(order.isGift || order.courierName?.includes('GIFT for ')) && (
                          <Badge tone="purple">Gift order. Hide the price</Badge>
                        )}
                        {order.stockDecrementFailed && <Badge tone="red">Stock issue</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-[#5a6478]">
                        {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date unknown'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-terracotta">{formatNaira(order.total)}</p>
                      {order.amountPaid != null && order.amountPaid !== order.total && (
                        <p className="text-xs text-[#5a6478]">
                          Paid: {formatNaira(order.amountPaid)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-none border border-[#e3d9c6] bg-[#f7f1e6] p-3 text-sm">
                      <p className="font-semibold text-[#5a6478]">Customer</p>
                      <p className="mt-1 break-words">{order.customerName || 'Name not given'}</p>
                      <p className="break-words text-[#5a6478]">{order.customerEmail || 'No email'}</p>
                      <p className="text-[#5a6478]">{order.customerPhone || 'No phone'}</p>
                    </div>
                    <div className="rounded-none border border-[#e3d9c6] bg-[#f7f1e6] p-3 text-sm">
                      <p className="font-semibold text-[#5a6478]">
                        {order.deliveryMethod === 'pickup'
                          ? 'Pickup'
                          : order.isGift
                            ? `Deliver to ${order.giftReceiverName || 'the receiver'}`
                            : 'Delivery'}
                      </p>
                      <p className="mt-1 break-words text-[#5a6478]">
                        {order.address || order.shippingAddress || 'At store'}
                      </p>
                      {order.paymentReference && (
                        <p className="mt-1 break-all text-xs text-[#5a6478]">
                          Ref: {order.paymentReference}
                        </p>
                      )}
                    </div>
                  </div>

                  {(order.isGift || order.courierName?.includes('GIFT for ')) && (
                    <div className="mt-3 border border-[#1E3777]/25 bg-[#1E3777]/5 p-3 text-sm sm:p-4">
                      <p className="font-bold text-[#1e3777]">Gift order</p>
                      {order.isGift ? (
                        <>
                          <p className="mt-1 break-words">
                            Receiver: <span className="font-semibold">{order.giftReceiverName || 'Name not given'}</span>
                            {order.giftReceiverPhone ? <> · {order.giftReceiverPhone}</> : null}
                          </p>
                          {order.giftMessage && (
                            <p className="mt-1 break-words text-[#5a6478]">
                              Message: “{order.giftMessage}”
                            </p>
                          )}
                          <p className="mt-1 text-[#5a6478]">
                            Wrapping: {order.giftWrapping
                              ? `Yes${(order.giftWrappingFee ?? 0) > 0 ? ` (${formatNaira(order.giftWrappingFee ?? 0)} paid)` : ' (free)'}`
                              : 'No'}
                          </p>
                          <ul className="mt-3 space-y-1.5 text-[#5a6478]">
                            <li>☐ Hide the price. Do not put a receipt with prices in the parcel</li>
                            {order.giftWrapping && <li>☐ Wrap the books</li>}
                            {order.giftMessage && <li>☐ Include the gift message</li>}
                            <li>
                              ☐ {order.deliveryMethod === 'pickup'
                                ? 'Keep ready for pickup as a gift'
                                : `Deliver to ${order.giftReceiverName || 'the receiver'} at the address above`}
                            </li>
                          </ul>
                        </>
                      ) : (
                        <p className="mt-1 break-words text-[#5a6478]">{order.courierName}</p>
                      )}
                    </div>
                  )}

                  <ul className="mt-4 divide-y divide-[#e3d9c6] rounded-none border border-[#e3d9c6]">
                    {order.items.map((item, i) => (
                      <li key={i} className="flex items-center justify-between gap-4 px-3 py-2.5 text-sm">
                        <span className="min-w-0 text-[#5a6478]">
                          {item.book.title}{' '}
                          <span className="text-[#5a6478]">×{item.quantity}</span>
                        </span>
                        <span className="shrink-0 font-semibold text-[#5a6478]">
                          {formatNaira(effectivePrice(item.book) * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.status !== 'delivered' && order.status !== 'cancelled' && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {order.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(order, 'processing')}
                          disabled={actionId === order.id}
                          className={btnSecondary}
                        >
                          Mark processing
                        </button>
                      )}
                      {(order.status === 'pending' || order.status === 'processing') && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(order, 'shipped')}
                          disabled={actionId === order.id}
                          className={btnSecondary}
                        >
                          Mark shipped
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(order, 'delivered')}
                        disabled={actionId === order.id}
                        className={btnPrimary}
                      >
                        Mark delivered
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOrderStatus(order, 'cancelled')}
                        disabled={actionId === order.id}
                        className={btnDangerQuiet}
                      >
                        Cancel order
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="space-y-4">
          <SectionHeader
            title="Book requests"
            subtitle={`${pendingRequests} waiting · ${requests.length} in total`}
          />
          {loading ? (
            <EmptyState>Loading requests...</EmptyState>
          ) : requests.length === 0 ? (
            <EmptyState>No book requests yet.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {requests.map(req => (
                <li key={req.id} className={`${cardCls} p-4`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#5a6478]">{req.bookTitle}</p>
                      <p className="text-sm text-[#5a6478]">by {req.author}</p>
                      <p className="mt-1 text-xs text-[#5a6478]">
                        Requested by {req.userName} ·{' '}
                        {new Date(req.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge tone={statusTone[req.status] ?? 'neutral'}>{req.status}</Badge>
                  </div>
                  {req.status === 'pending' && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#e3d9c6] pt-3">
                      <button
                        type="button"
                        onClick={() => handleRequestStatus(req.id, 'fulfilled')}
                        disabled={actionId === req.id}
                        className={btnPrimary}
                      >
                        Mark fulfilled
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestStatus(req.id, 'cancelled')}
                        disabled={actionId === req.id}
                        className={btnDangerQuiet}
                      >
                        Cancel request
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'categories' && (
        <div className="max-w-3xl space-y-4">
          <SectionHeader
            title="Categories"
            subtitle="Shelves customers browse in the store."
          />
          <form onSubmit={handleAddCategory} className={`${cardCls} p-4 sm:p-5`}>
            <Field label="New category">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={newCategory}
                  onChange={e => setNewCategory(e.target.value)}
                  placeholder="For example Christian Living"
                  className={inputCls}
                />
                <button
                  type="submit"
                  disabled={catSaving || !newCategory.trim()}
                  className={`${btnPrimary} shrink-0`}
                >
                  {catSaving ? 'Adding...' : 'Add category'}
                </button>
              </div>
            </Field>
          </form>
          {categories.length === 0 ? (
            <EmptyState>No categories yet. Add the first one above.</EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {categories.map(cat => {
                const count = books.filter(b => b.category === cat.name).length
                return (
                  <li
                    key={cat.id}
                    className={`${cardCls} flex items-center justify-between gap-3 p-4`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#5a6478]">{cat.name}</p>
                      <p className="text-xs text-[#5a6478]">
                        {count} book{count === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id, cat.name)}
                      className={`${btnDangerQuiet} shrink-0`}
                    >
                      Delete
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'club' && (
        <div className="max-w-3xl space-y-4">
          <SectionHeader
            title="Club and events"
            subtitle="Book club meetings and events customers can join."
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingMeeting(null)
                  setMeetingForm(INITIAL_MEETING)
                  setIsMeetingFormOpen(true)
                }}
                className={btnPrimary}
              >
                Schedule event
              </button>
            }
          />
          {meetings.length === 0 ? (
            <EmptyState>No events scheduled yet.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {meetings.map(meeting => (
                <li key={meeting.id} className={`${cardCls} p-4 sm:p-5`}>
                  {meeting.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={meeting.imageUrl} alt="" className="mb-4 aspect-video w-full rounded-none border border-[#e3d9c6] object-cover" />
                  )}
                  <div className="flex gap-4">
                    <div className="flex h-fit w-16 shrink-0 flex-col items-center rounded-none border border-[#e3d9c6] bg-[#f7f1e6] px-2 py-3 text-center">
                      <span className="text-xs font-bold uppercase text-terracotta">
                        {new Date(meeting.date).toLocaleDateString('en-US', { month: 'short' })}
                      </span>
                      <span className="text-2xl font-bold leading-tight text-[#5a6478]">
                        {new Date(meeting.date).getDate()}
                      </span>
                      {meeting.time && (
                        <span className="text-xs text-[#5a6478]">{meeting.time}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Badge
                        tone={
                          meeting.type === 'discussion'
                            ? 'blue'
                            : meeting.type === 'event'
                              ? 'purple'
                              : 'green'
                        }
                      >
                        {meeting.type}
                      </Badge>
                      <h3 className="mt-2 font-semibold text-[#5a6478]">{meeting.title}</h3>
                      {meeting.description && (
                        <p className="mt-1 text-sm leading-relaxed text-[#5a6478]">
                          {meeting.description}
                        </p>
                      )}
                      <div className="mt-2 space-y-0.5 text-sm text-[#5a6478]">
                        {meeting.location && <p>Location: {meeting.location}</p>}
                        {meeting.bookTitle && <p>Book: {meeting.bookTitle}</p>}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[#e3d9c6] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMeeting(meeting)
                        setMeetingForm(meeting)
                        setIsMeetingFormOpen(true)
                      }}
                      className={btnSecondary}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMeeting(meeting)}
                      disabled={actionId === meeting.id}
                      className={btnDangerQuiet}
                    >
                      {actionId === meeting.id ? 'Cancelling...' : 'Cancel event'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'gallery' && (
        <div className="space-y-4">
          <SectionHeader title="Gallery" subtitle="Photos shown on the storefront." />
          <form onSubmit={handleAddGallery} className={`${cardCls} p-4 sm:p-5`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Image link">
                <input
                  value={galleryUrl}
                  onChange={e => setGalleryUrl(e.target.value)}
                  placeholder="https://..."
                  required
                  className={inputCls}
                />
              </Field>
              <Field label="Caption (optional)">
                <input
                  value={galleryTitle}
                  onChange={e => setGalleryTitle(e.target.value)}
                  placeholder="What the photo shows"
                  className={inputCls}
                />
              </Field>
            </div>
            <button
              type="submit"
              disabled={gallerySaving || !galleryUrl.trim()}
              className={`${btnPrimary} mt-4 w-full sm:w-auto`}
            >
              {gallerySaving ? 'Adding...' : 'Add image'}
            </button>
          </form>
          {gallery.length === 0 ? (
            <EmptyState>No gallery images yet.</EmptyState>
          ) : (
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {gallery.map(item => (
                <li key={item.id} className={`${cardCls} overflow-hidden`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.title ?? 'Gallery image'}
                    className="aspect-square w-full object-cover"
                  />
                  <div className="p-3">
                    <p className="truncate text-sm text-[#5a6478]">{item.title || 'No caption'}</p>
                    <button
                      type="button"
                      onClick={() => handleDeleteGallery(item.id)}
                      disabled={actionId === item.id}
                      className={`${btnDangerQuiet} -ml-3 mt-1`}
                    >
                      {actionId === item.id ? 'Removing...' : 'Remove'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === 'admins' && (
        <div className="max-w-3xl space-y-4">
          <SectionHeader
            title="Admins"
            subtitle="People with full access to this dashboard."
          />
          <form onSubmit={handleAddAdmin} className={`${cardCls} p-4 sm:p-5`}>
            <Field
              label="Add an admin by email"
              hint="They sign in with Google using this email, then open the admin page."
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={e => setNewAdminEmail(e.target.value)}
                  placeholder="person@example.com"
                  className={inputCls}
                />
                <button
                  type="submit"
                  disabled={adminSaving || !newAdminEmail.trim()}
                  className={`${btnPrimary} shrink-0`}
                >
                  {adminSaving ? 'Adding...' : 'Add admin'}
                </button>
              </div>
            </Field>
          </form>
          <section className={`${cardCls} p-4 sm:p-5`}>
            <h3 className="text-base font-bold text-[#5a6478]">Current admins</h3>
            {adminList.length === 0 ? (
              <p className="mt-3 text-sm text-[#5a6478]">Loading admins...</p>
            ) : (
              <ul className="mt-2 divide-y divide-[#e3d9c6]">
                {adminList.map((admin, i) => (
                  <li key={admin.email ?? i} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#5a6478]">{admin.email}</p>
                      <p className="text-xs text-[#5a6478]">
                        {admin.type === 'system' ? 'System admin' : 'Delegated admin'}
                      </p>
                    </div>
                    {admin.type !== 'system' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAdmin(admin.email)}
                        className={`${btnDangerQuiet} shrink-0`}
                      >
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-4">
          <SectionHeader
            title="Users"
            subtitle={`${adminUsers.length} registered user${adminUsers.length === 1 ? '' : 's'}`}
          />
          <input
            type="text"
            value={userSearch}
            onChange={e => setUserSearch(e.target.value)}
            placeholder="Search by name or email"
            aria-label="Search users"
            className={`${inputCls} md:max-w-sm`}
          />
          {usersLoading ? (
            <EmptyState>Loading users...</EmptyState>
          ) : adminUsers.length === 0 ? (
            <EmptyState>No users have signed up yet.</EmptyState>
          ) : filteredUsers.length === 0 ? (
            <EmptyState>No users match this search.</EmptyState>
          ) : (
            <>
              <ul className="space-y-3 md:hidden">
                {filteredUsers.map(u => (
                  <li key={u.id} className={`${cardCls} p-4`}>
                    <p className="font-semibold text-[#5a6478]">{u.displayName}</p>
                    <p className="break-words text-sm text-[#5a6478]">{u.email}</p>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                          Provider
                        </dt>
                        <dd className="mt-0.5 capitalize text-[#5a6478]">{u.provider}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                          Joined
                        </dt>
                        <dd className="mt-0.5 text-[#5a6478]">
                          {new Date(u.createdAt).toLocaleDateString('en-NG', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-[#5a6478]">
                          Last sign in
                        </dt>
                        <dd className="mt-0.5 text-[#5a6478]">
                          {u.lastSignIn
                            ? new Date(u.lastSignIn).toLocaleDateString('en-NG', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Never'}
                        </dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
              <div className={`${cardCls} hidden overflow-hidden md:block`}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#e3d9c6] bg-[#f7f1e6] text-left">
                      <th className="px-4 py-3 font-semibold text-[#5a6478]">Name</th>
                      <th className="px-4 py-3 font-semibold text-[#5a6478]">Email</th>
                      <th className="px-4 py-3 font-semibold text-[#5a6478]">Provider</th>
                      <th className="px-4 py-3 font-semibold text-[#5a6478]">Joined</th>
                      <th className="px-4 py-3 font-semibold text-[#5a6478]">Last sign in</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e3d9c6]">
                    {filteredUsers.map(u => (
                      <tr key={u.id} className="hover:bg-[#f7f1e6]/60">
                        <td className="px-4 py-3 font-semibold text-[#5a6478]">{u.displayName}</td>
                        <td className="px-4 py-3 text-[#5a6478]">{u.email}</td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">{u.provider}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[#5a6478]">
                          {new Date(u.createdAt).toLocaleDateString('en-NG', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-[#5a6478]">
                          {u.lastSignIn
                            ? new Date(u.lastSignIn).toLocaleDateString('en-NG', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Never'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="max-w-3xl space-y-4">
          <SectionHeader
            title="Settings"
            subtitle="Store details shown across the website."
          />
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Contact details</h3>
              <Field label="Store email" hint="Shown in the top bar and footer.">
                <input
                  type="email"
                  value={siteSettings.email}
                  onChange={e => setSiteSettings(s => ({ ...s, email: e.target.value }))}
                  placeholder="penlibrary@email.com"
                  className={inputCls}
                />
              </Field>
              <Field
                label="Phone / WhatsApp number"
                hint="Digits only with country code, no plus sign or spaces. Used for WhatsApp links and the contact page."
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={siteSettings.phone}
                  onChange={e =>
                    setSiteSettings(s => ({ ...s, phone: e.target.value.replace(/\D/g, '') }))
                  }
                  placeholder="2348000000000"
                  className={inputCls}
                />
              </Field>
              <Field label="Store address" hint="Shown in the footer and contact page.">
                <input
                  type="text"
                  value={siteSettings.address}
                  onChange={e => setSiteSettings(s => ({ ...s, address: e.target.value }))}
                  placeholder="Okuru-Ama, Port Harcourt, Rivers State, Nigeria"
                  className={inputCls}
                />
              </Field>
              <Field label="Pickup address" hint="Shown to customers who choose free pickup.">
                <input
                  type="text"
                  value={siteSettings.pickup_address}
                  onChange={e =>
                    setSiteSettings(s => ({ ...s, pickup_address: e.target.value }))
                  }
                  placeholder="Pen Library Services, Port Harcourt, Rivers State"
                  className={inputCls}
                />
              </Field>
            </section>

            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Manual delivery fees</h3>
              <p className="text-sm text-[#5a6478]">Customers pick a zone at checkout. Pickup is always free. Fees apply immediately after saving.</p>
              <Field label="Within Port Harcourt fee (₦)">
                <input type="number" min={0} inputMode="numeric" value={siteSettings.delivery_fee_port_harcourt}
                  onChange={e => setSiteSettings(s => ({ ...s, delivery_fee_port_harcourt: e.target.value.replace(/\D/g, '') }))}
                  placeholder="2500" className={inputCls} />
              </Field>
              <Field label="Nationwide fee (₦)" hint="Outside Port Harcourt.">
                <input type="number" min={0} inputMode="numeric" value={siteSettings.delivery_fee_nationwide}
                  onChange={e => setSiteSettings(s => ({ ...s, delivery_fee_nationwide: e.target.value.replace(/\D/g, '') }))}
                  placeholder="2500" className={inputCls} />
              </Field>
              <Field label="Free delivery from (₦)" hint="Orders at or above this subtotal get free delivery. Set 0 to turn free delivery off.">
                <input type="number" min={0} inputMode="numeric" value={siteSettings.free_delivery_threshold}
                  onChange={e => setSiteSettings(s => ({ ...s, free_delivery_threshold: e.target.value.replace(/\D/g, '') }))}
                  placeholder="20000" className={inputCls} />
              </Field>
            </section>


            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Gift orders</h3>
              <p className="text-sm text-[#5a6478]">
                Customers can send books as a gift at checkout, with a message for the receiver.
                We hide the price on gift orders. The wrapping fee below is added to the total
                only when the customer asks for wrapping.
              </p>
              <Field label="Gift wrapping fee (₦)" hint="Set 0 for free wrapping.">
                <input type="number" min={0} inputMode="numeric" value={siteSettings.gift_wrapping_fee}
                  onChange={e => setSiteSettings(s => ({ ...s, gift_wrapping_fee: e.target.value.replace(/\D/g, '') }))}
                  placeholder="0" className={inputCls} />
              </Field>
            </section>

            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Stock warnings and display</h3>
              <Field
                label="Low stock warning number"
                hint="Books with this many copies or fewer are marked Low stock in admin. Set 0 to only warn when a book is out of stock."
              >
                <input type="number" min={0} inputMode="numeric" value={siteSettings.low_stock_threshold}
                  onChange={e => setSiteSettings(s => ({ ...s, low_stock_threshold: e.target.value.replace(/\D/g, '') }))}
                  placeholder="3" className={inputCls} />
              </Field>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#5a6478]">Show stock number to customers</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5a6478]">
                    On: customers see the exact copies left. Off: customers only see In stock. You always see the exact number in admin.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={siteSettings.show_stock_count_to_customers !== 'false'}
                  aria-label="Show stock number to customers"
                  onClick={() => setSiteSettings(s => ({ ...s, show_stock_count_to_customers: s.show_stock_count_to_customers === 'false' ? 'true' : 'false' }))}
                  className={`relative h-9 w-16 shrink-0 rounded-none border-2 transition-colors ${siteSettings.show_stock_count_to_customers !== 'false' ? 'border-[#1E3777] bg-[#1E3777]' : 'border-[#b9c6e4] bg-white'}`}
                >
                  <span className={`absolute top-[3px] h-6 w-6 rounded-none transition-all ${siteSettings.show_stock_count_to_customers !== 'false' ? 'left-[34px] bg-white' : 'left-[3px] bg-[#5a6478]'}`} />
                </button>
              </div>
              <p className="text-sm font-semibold text-[#5a6478]">
                {siteSettings.show_stock_count_to_customers !== 'false' ? 'Customers see the exact stock number.' : 'Customers only see In stock.'}
              </p>
            </section>

            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Announcement bar</h3>
              <Field
                label="Top banner text"
                hint="Shown at the top of every page. Clear it to hide the bar. Keep it in step with the delivery fees above."
              >
                <input
                  type="text"
                  value={siteSettings.announcement_bar}
                  onChange={e =>
                    setSiteSettings(s => ({ ...s, announcement_bar: e.target.value }))
                  }
                  placeholder="Free delivery on orders over ₦20,000"
                  className={inputCls}
                />
              </Field>
            </section>

            <section className={`${cardCls} space-y-4 p-4 sm:p-5`}>
              <h3 className="text-base font-bold text-[#5a6478]">Social and community</h3>
              <Field label="Instagram link">
                <input
                  type="url"
                  value={siteSettings.instagram_url}
                  onChange={e => setSiteSettings(s => ({ ...s, instagram_url: e.target.value }))}
                  placeholder="https://instagram.com/pen_library_services"
                  className={inputCls}
                />
              </Field>
              <Field label="WhatsApp community link" hint="The join button on the Book Club page.">
                <input
                  type="url"
                  value={siteSettings.whatsapp_community_url}
                  onChange={e =>
                    setSiteSettings(s => ({ ...s, whatsapp_community_url: e.target.value }))
                  }
                  placeholder="https://chat.whatsapp.com/..."
                  className={inputCls}
                />
              </Field>
              <Field label="WhatsApp group link (optional)">
                <input
                  type="url"
                  value={siteSettings.whatsapp_group_url}
                  onChange={e =>
                    setSiteSettings(s => ({ ...s, whatsapp_group_url: e.target.value }))
                  }
                  placeholder="https://chat.whatsapp.com/..."
                  className={inputCls}
                />
              </Field>
            </section>

            {/* Sticky save bar: Settings is a long form, so Save stays
                reachable at the bottom instead of only after scrolling. */}
            <div className="sticky bottom-3 z-30 flex items-center justify-between gap-3 rounded-none border border-[#e3d9c6] bg-white/95 p-3 shadow-lg backdrop-blur">
              <p className="hidden text-sm text-[#5a6478] sm:block">
                {settingsLoaded ? 'Changes go live across the site after saving.' : 'Loading your saved settings...'}
              </p>
              <button
                type="submit"
                disabled={settingsSaving || !settingsLoaded}
                className={`${btnPrimary} w-full sm:w-auto`}
              >
                {settingsSaving ? 'Saving...' : settingsLoaded ? 'Save settings' : 'Loading settings...'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isBookFormOpen && (
        <BookForm
          key={bookFormKey}
          initial={bookFormInitial}
          editing={editingBook}
          categories={categories}
          existingBooks={books}
          onClose={() => {
            setIsBookFormOpen(false)
            setEditingBook(null)
          }}
          onSave={handleSaveBook}
          onUpdateExisting={handleUpdateExistingBook}
          onLoadExisting={openEditBook}
          onAddCategory={handleAddCategoryByName}
          notify={addToast}
        />
      )}

      {isBulkOpen && (
        <BulkImport
          existingBooks={books}
          onClose={() => setIsBulkOpen(false)}
          onImport={handleBulkImport}
          notify={addToast}
        />
      )}

      {isMeetingFormOpen && (
        <Modal
          title={editingMeeting ? 'Edit event' : 'Schedule event'}
          onClose={() => setIsMeetingFormOpen(false)}
        >
          <form onSubmit={handleSaveMeeting} className="space-y-4">
            <Field label="Event title">
              <input
                required
                value={meetingForm.title ?? ''}
                onChange={e => setMeetingForm({ ...meetingForm, title: e.target.value })}
                placeholder="For example Monthly Book Review"
                className={inputCls}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date">
                <input
                  type="date"
                  required
                  value={meetingForm.date ?? ''}
                  onChange={e => setMeetingForm({ ...meetingForm, date: e.target.value })}
                  className={inputCls}
                />
              </Field>
              <Field label="Time">
                <input
                  type="time"
                  required
                  value={meetingForm.time ?? ''}
                  onChange={e => setMeetingForm({ ...meetingForm, time: e.target.value })}
                  className={inputCls}
                />
              </Field>
            </div>
            <Field label="Type">
              <AdminSelect
                value={meetingForm.type ?? 'discussion'}
                onChange={e =>
                  setMeetingForm({ ...meetingForm, type: e.target.value as ClubMeeting['type'] })
                }
                aria-label="Event type"
              >
                <option value="discussion">Book discussion</option>
                <option value="event">Social event</option>
                <option value="meetup">Meetup</option>
              </AdminSelect>
            </Field>
            <Field label="Location">
              <input
                required
                value={meetingForm.location ?? ''}
                onChange={e => setMeetingForm({ ...meetingForm, location: e.target.value })}
                placeholder="Physical address or Google Meet link"
                className={inputCls}
              />
            </Field>
            <Field label="Description">
              <textarea
                required
                rows={3}
                value={meetingForm.description ?? ''}
                onChange={e => setMeetingForm({ ...meetingForm, description: e.target.value })}
                placeholder="What will happen at this event?"
                className={textareaCls}
              />
            </Field>
            <Field label="Event image (optional)" hint="Shown on the club, events and home pages.">
              {meetingForm.imageUrl ? (
                <div className="space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={meetingForm.imageUrl} alt="Event image preview" className="aspect-video w-full rounded-none border border-[#e3d9c6] object-cover" />
                  <button type="button" onClick={() => setMeetingForm({ ...meetingForm, imageUrl: '' })} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-red-600 hover:underline">
                    Remove image
                  </button>
                </div>
              ) : null}
              <label className={`${btnSecondary} mt-1 inline-flex cursor-pointer items-center justify-center`}>
                {eventImageUploading ? 'Uploading...' : meetingForm.imageUrl ? 'Change photo' : 'Take or choose a photo'}
                <input type="file" accept="image/*" onChange={handleEventImageUpload} disabled={eventImageUploading} className="hidden" aria-label="Upload event image" />
              </label>
            </Field>
            <Field label="Linked book (optional)">
              <AdminSelect
                value={meetingForm.bookId ?? ''}
                onChange={e => {
                  const book = books.find(b => b.id === e.target.value)
                  setMeetingForm({
                    ...meetingForm,
                    bookId: e.target.value || undefined,
                    bookTitle: book?.title,
                  })
                }}
                aria-label="Linked book"
              >
                <option value="">None</option>
                {books.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </AdminSelect>
            </Field>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setIsMeetingFormOpen(false)}
                className={btnQuiet}
              >
                Cancel
              </button>
              <button type="submit" disabled={meetingSaving || eventImageUploading} className={btnPrimary}>
                {meetingSaving ? 'Saving...' : editingMeeting ? 'Save changes' : 'Schedule event'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </AdminShell>
  )
}
