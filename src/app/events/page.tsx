'use client'
import { useState, useEffect } from 'react'
import { getClubMeetings, rsvpMeeting, hasUserRSVP } from '../../lib/db'
import type { ClubMeeting } from '../../lib/types'
import { useAuth } from '../../context/AuthContext'
import Link from 'next/link'
import { BOOK_CLUB_JOIN_FORM_URL } from '../../lib/book-club'

function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}

function ClockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
    </svg>
  )
}

const TYPE_LABELS: Record<string, string> = {
  event: 'Event',
  meetup: 'Meetup',
  discussion: 'Book Discussion',
}

export default function EventsPage() {
  const [events, setEvents] = useState<ClubMeeting[]>([])
  const [loading, setLoading] = useState(true)
  const [rsvping, setRsvping] = useState<string | null>(null)
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, boolean>>({})
  const [rsvpSuccess, setRsvpSuccess] = useState<string | null>(null)
  const { user, loginWithGoogle } = useAuth()

  useEffect(() => {
    getClubMeetings()
      .then(async data => {
        const filtered = data.filter(m => m.type === 'event' || m.type === 'meetup')
        setEvents(filtered)
        setLoading(false)
        if (user) {
          const checks = await Promise.all(filtered.map(ev => hasUserRSVP(ev.id, user.uid)))
          const map: Record<string, boolean> = {}
          filtered.forEach((ev, i) => { if (checks[i]) map[ev.id] = true })
          setRsvpedIds(map)
        }
      })
      .catch(() => setLoading(false))
  }, [user])

  async function handleRSVP(eventId: string) {
    if (!user) return
    setRsvping(eventId)
    try {
      const already = await hasUserRSVP(eventId, user.uid)
      if (!already) await rsvpMeeting(eventId, user.uid, user.email || undefined)
      setRsvpedIds(prev => ({ ...prev, [eventId]: true }))
      setRsvpSuccess(eventId)
      setTimeout(() => setRsvpSuccess(null), 3000)
    } catch {
      // silently fail — RSVP is non-critical
    } finally {
      setRsvping(null)
    }
  }

  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
  const upcoming = events
    .filter(e => new Date(e.date) >= startOfToday)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  const past = events
    .filter(e => new Date(e.date) < startOfToday)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  const nextEvent = upcoming[0]
  const laterEvents = upcoming.slice(1)

  return (
    <>
      {/* Hero */}
      <div className="-mx-4 sm:-mx-6 lg:-mx-8" style={{ backgroundColor: '#1E3777' }}>
        <div className="mx-auto max-w-7xl px-4 py-12 text-left sm:px-8 md:py-20 lg:px-12">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-8 h-0.5" style={{ backgroundColor: '#F07A22' }} />
              <p className="text-white/50 text-xs font-semibold tracking-[0.3em] uppercase">Pen Library</p>
            </div>
            <h1 className="mb-5 break-words text-3xl font-bold leading-tight text-white sm:text-4xl md:text-5xl">
              Seminars &amp; Events
            </h1>
            <p className="text-base leading-relaxed text-white/70 sm:text-lg">
              Transformative sessions on leadership, career development, and personal growth. Join us in person or online.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-12 text-left sm:px-6 sm:py-14 lg:px-8">

        {loading ? (
          <div role="status" aria-busy="true" aria-label="Loading events">
            <div className="mb-6 h-52 animate-pulse bg-[#F5F5F5]" />
            <div className="grid gap-6 md:grid-cols-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-56 animate-pulse bg-[#F5F5F5]" />
              ))}
            </div>
          </div>
        ) : upcoming.length === 0 ? (
          <div className="border border-dashed border-[#EBEBEB] p-8 text-left sm:p-12">
            <div className="mb-6 flex h-14 w-14 items-center justify-center border-2 border-[#EBEBEB]" style={{ color: '#1E3777' }}>
              <CalendarIcon />
            </div>
            <h2 className="text-xl font-bold text-charcoal mb-3">No Upcoming Events</h2>
            <p className="mb-8 max-w-md text-sm leading-relaxed text-charcoal/55">
              Please check back soon. You can also join our Book Club for monthly meetups and discussions.
            </p>
            <a
              href={BOOK_CLUB_JOIN_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-none px-8 py-3 text-sm font-bold uppercase tracking-widest text-white"
              style={{ backgroundColor: '#F07A22' }}
            >
              Join Book Club
            </a>
          </div>
        ) : (
          <>
          {nextEvent && (
            <section className="mb-12 border-2 p-6 text-left sm:p-8" style={{ borderColor: '#1E3777' }} aria-label="Next event">
              {nextEvent.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={nextEvent.imageUrl} alt="" className="mb-5 aspect-video w-full rounded-none object-cover" />
              )}
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: '#F07A22' }}>
                Next event · {new Date(nextEvent.date).toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })}
                {nextEvent.time ? ` · ${nextEvent.time}` : ''}
              </p>
              <h2 className="mb-3 break-words text-2xl font-bold text-charcoal sm:text-3xl">{nextEvent.title}</h2>
              {nextEvent.description && <p className="mb-4 max-w-2xl text-sm leading-relaxed text-charcoal/60">{nextEvent.description}</p>}
              {nextEvent.location && (
                <p className="mb-6 break-words text-sm text-charcoal/55">
                  {nextEvent.location.startsWith('http') ? 'Online event' : nextEvent.location}
                </p>
              )}
              {user ? (
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => handleRSVP(nextEvent.id)}
                    disabled={!!rsvpedIds[nextEvent.id] || rsvping === nextEvent.id}
                    className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: rsvpedIds[nextEvent.id] ? '#4b7c52' : '#F07A22' }}
                  >
                    {rsvpedIds[nextEvent.id] ? 'Registered' : rsvping === nextEvent.id ? 'Registering…' : 'Register Now'}
                  </button>
                  {nextEvent.location?.startsWith('http') && (
                    <a href={nextEvent.location} target="_blank" rel="noopener noreferrer" className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#1E3777' }}>
                      Join Online
                    </a>
                  )}
                </div>
              ) : (
                <div className="max-w-md text-left">
                  <button
                    onClick={loginWithGoogle}
                    className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: '#1E3777' }}
                  >
                    Sign in to RSVP
                  </button>
                  <p className="mt-3 text-xs leading-relaxed text-charcoal/60">
                    Sign in to track orders and save wishlist.
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-charcoal/45">
                    You can also check out as a guest, no account needed.
                  </p>
                </div>
              )}
              {rsvpSuccess === nextEvent.id && <p className="mt-4 text-sm font-medium text-green-700" role="status">You&apos;re registered!</p>}
            </section>
          )}
          {laterEvents.length > 0 && (
            <h2 className="mb-6 border-l-4 pl-3 text-left text-xl font-bold uppercase tracking-[0.12em] text-charcoal" style={{ borderColor: '#F07A22' }}>More Upcoming Events</h2>
          )}
          <div className="grid gap-6 md:grid-cols-2">
            {laterEvents.map(event => {
              const d = new Date(event.date)
              const isOnline = (event.location ?? '').startsWith('http')
              const registered = rsvpedIds[event.id]

              return (
                <div key={event.id} className="flex min-w-0 flex-col border border-[#EBEBEB] bg-white text-left">
                  {/* Date bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EBEBEB] px-5 py-3 sm:px-6" style={{ backgroundColor: '#1E3777' }}>
                    <span className="text-white font-bold text-sm uppercase tracking-widest">
                      {d.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </span>
                    <span className="text-white/50 text-xs uppercase tracking-wide font-medium border border-white/20 px-2 py-0.5">
                      {TYPE_LABELS[event.type] ?? event.type}
                    </span>
                  </div>

                  {event.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={event.imageUrl} alt="" className="aspect-video w-full rounded-none object-cover" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-4 p-5 sm:p-6">
                    <h3 className="text-xl font-bold text-charcoal leading-snug">{event.title}</h3>
                    <p className="text-charcoal/65 text-sm leading-relaxed line-clamp-3">{event.description}</p>

                    <div className="flex flex-col gap-2 text-sm text-charcoal/60">
                      {event.time && (
                        <span className="flex items-center gap-2">
                          <ClockIcon /> {event.time}
                        </span>
                      )}
                      {event.location && (
                        isOnline ? (
                          <span className="flex items-center gap-2">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg>
                            Online Event
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <PinIcon /> {event.location}
                          </span>
                        )
                      )}
                    </div>

                    <div className="mt-auto pt-4 border-t border-[#EBEBEB]">
                      {rsvpSuccess === event.id && (
                        <p className="text-sm font-medium text-green-700 mb-3">You&apos;re registered!</p>
                      )}
                      {user ? (
                        isOnline && event.location ? (
                          <div className="flex gap-3">
                            <a
                              href={event.location}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 flex-1 rounded-none px-3 py-3 text-center text-sm font-bold uppercase tracking-widest text-white"
                              style={{ backgroundColor: '#F07A22' }}
                            >
                              Join Online
                            </a>
                            {!registered && (
                              <button
                                onClick={() => handleRSVP(event.id)}
                                disabled={rsvping === event.id}
                                className="rounded-none border border-charcoal/20 px-4 py-3 text-sm font-bold uppercase tracking-wide text-charcoal transition-colors hover:border-charcoal"
                              >
                                RSVP
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => handleRSVP(event.id)}
                            disabled={registered || rsvping === event.id}
                            className="w-full rounded-none py-3 text-sm font-bold uppercase tracking-widest text-white transition-colors"
                            style={{ backgroundColor: registered ? '#4b7c52' : '#1E3777' }}
                          >
                            {registered ? 'Registered' : rsvping === event.id ? 'Registering...' : 'Register Now'}
                          </button>
                        )
                      ) : (
                        <div className="text-left">
                          <button
                            onClick={loginWithGoogle}
                            className="rounded-none px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
                            style={{ backgroundColor: '#1E3777' }}
                          >
                            Sign in to RSVP
                          </button>
                          <p className="mt-2 text-xs leading-relaxed text-charcoal/60">
                            Sign in to track orders and save wishlist.
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-charcoal/45">
                            You can also check out as a guest, no account needed.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          </>
        )}

        {/* Past events gallery */}
        {!loading && (
          <section className="mt-16 text-left" aria-label="Past events">
            <h2 className="mb-6 border-l-4 pl-3 text-left text-xl font-bold uppercase tracking-[0.12em] text-charcoal" style={{ borderColor: '#F07A22' }}>Past Events</h2>
            {past.length === 0 ? (
              <div className="border border-dashed border-[#EBEBEB] p-8 text-left">
                <p className="mb-5 text-sm leading-relaxed text-charcoal/55">
                  No past events to show yet. Join the Book Club for regular discussions and meetups.
                </p>
                <a href={BOOK_CLUB_JOIN_FORM_URL} target="_blank" rel="noopener noreferrer" className="inline-block rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white" style={{ backgroundColor: '#1E3777' }}>
                  Join Book Club
                </a>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {past.map(event => (
                  <div key={event.id} className="min-w-0 border border-[#EBEBEB] p-5 text-left">
                    {event.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={event.imageUrl} alt="" className="mb-4 aspect-video w-full rounded-none object-cover" />
                    )}
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-widest" style={{ color: '#F07A22' }}>
                      {new Date(event.date).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}
                      {' · '}{TYPE_LABELS[event.type] ?? event.type}
                    </p>
                    <h3 className="mb-1 break-words font-bold text-charcoal">{event.title}</h3>
                    {event.description && <p className="line-clamp-3 text-sm leading-relaxed text-charcoal/55">{event.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Book club CTA */}
        <div className="mt-16 border border-[#EBEBEB] p-6 text-left sm:p-10 md:p-14">
          <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: '#F07A22' }}>Book Club</p>
          <h2 className="text-2xl font-bold text-charcoal mb-3">Looking for regular meetups?</h2>
          <p className="mb-8 max-w-md text-sm leading-relaxed text-charcoal/60">
            Our Book Club runs book discussions, recommendations and community sessions.
          </p>
          <Link
            href="/club"
            className="inline-block rounded-none px-8 py-4 text-sm font-bold uppercase tracking-widest text-white"
            style={{ backgroundColor: '#F07A22' }}
          >
            Explore Book Club
          </Link>
        </div>
      </div>
    </>
  )
}
