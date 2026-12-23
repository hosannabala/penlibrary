'use client'
import { useState, useEffect } from 'react'
import { getClubMeetings, addClubMember, rsvpMeeting, hasUserRSVP } from '../../lib/db'
import type { ClubMeeting } from '../../lib/types'
import { useAuth } from '../../context/AuthContext'
import { useSiteSettings } from '../../context/SiteSettingsContext'

const FEATURES = [
  {
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    ),
    title: 'Book Recommendations',
    body: 'Reading picks and monthly reads to help you choose what to read next.',
  },
  {
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
    title: 'Live Discussions',
    body: 'Conversations with fellow readers about the books you are reading.',
  },
  {
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    title: 'Community Events',
    body: 'Meetups and community events for readers, in person or online.',
  },
]

const MEETING_TYPE_LABELS: Record<string, string> = {
  discussion: 'Book Discussion',
  event: 'Social Event',
  meetup: 'Meetup',
}

export default function ClubPage() {
  const [meetings, setMeetings] = useState<ClubMeeting[]>([])
  const [loading, setLoading] = useState(true)
  const [joinEmail, setJoinEmail] = useState('')
  const [joining, setJoining] = useState(false)
  const [joined, setJoined] = useState(false)
  const [rsvping, setRsvping] = useState<string | null>(null)
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, boolean>>({})
  const { user } = useAuth()
  const { whatsapp_community_url, email } = useSiteSettings()

  useEffect(() => {
    getClubMeetings()
      .then(data => { setMeetings(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (user?.email) setJoinEmail(user.email)
  }, [user])

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    if (!joinEmail.trim()) return
    setJoining(true)
    try {
      await addClubMember(joinEmail.trim(), user?.uid)
      setJoined(true)
    } catch {
      // silently fail
    } finally {
      setJoining(false)
    }
  }

  async function handleRSVP(meetingId: string) {
    if (!user?.uid) return
    setRsvping(meetingId)
    try {
      const already = await hasUserRSVP(meetingId, user.uid)
      if (!already) await rsvpMeeting(meetingId, user.uid, user.email || undefined)
      setRsvpedIds(prev => ({ ...prev, [meetingId]: true }))
    } catch {
      // silently fail
    } finally {
      setRsvping(null)
    }
  }

  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
  const upcoming = meetings
    .filter(m => new Date(m.date) >= startOfToday)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  const past = meetings
    .filter(m => new Date(m.date) < startOfToday)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  const nextMeeting = upcoming[0]
  const laterMeetings = upcoming.slice(1)

  function meetingCard(meeting: ClubMeeting) {
    return (
      <div key={meeting.id} className="flex min-w-0 flex-col border border-[#EBEBEB] text-left md:flex-row">
        <div className="flex shrink-0 items-center justify-start gap-2 px-5 py-4 md:min-w-[90px] md:flex-col md:justify-center md:gap-0 md:px-6 md:py-6" style={{ backgroundColor: '#1E3777' }}>
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/60">
            {new Date(meeting.date).toLocaleDateString('en-US', { month: 'short' })}
          </span>
          <span className="text-3xl font-bold leading-none text-white">{new Date(meeting.date).getDate()}</span>
          {meeting.time && <span className="mt-1 text-[10px] text-white/60">{meeting.time}</span>}
        </div>
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: '#F07A22', borderColor: '#F07A22' }}>
              {MEETING_TYPE_LABELS[meeting.type] ?? meeting.type}
            </span>
            {meeting.location && (
              <span className="break-words text-[10px] uppercase tracking-wide text-charcoal/50">
                {meeting.location.startsWith('http') ? 'Online' : meeting.location}
              </span>
            )}
          </div>
          <h3 className="mb-1 break-words text-base font-bold text-charcoal">{meeting.title}</h3>
          {meeting.description && <p className="mb-4 text-sm leading-relaxed text-charcoal/60">{meeting.description}</p>}
          {meeting.bookTitle && (
            <p className="mb-4 text-xs text-charcoal/50">
              Reading: <span className="font-semibold text-charcoal">{meeting.bookTitle}</span>
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {(meeting.location ?? '').startsWith('http') && (
              <a href={meeting.location} target="_blank" rel="noopener noreferrer" className="rounded-none px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#1E3777' }}>
                Join Online
              </a>
            )}
            {user && (
              <button
                onClick={() => handleRSVP(meeting.id)}
                disabled={!!rsvpedIds[meeting.id] || rsvping === meeting.id}
                className="rounded-none border px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-colors disabled:opacity-60"
                style={rsvpedIds[meeting.id]
                  ? { backgroundColor: '#F07A22', borderColor: '#F07A22', color: 'white' }
                  : { borderColor: '#EBEBEB', color: '#2E2E2E' }}
              >
                {rsvpedIds[meeting.id] ? 'RSVP\'d' : rsvping === meeting.id ? 'RSVPing…' : 'RSVP'}
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="py-10 text-left">

      {/* Hero */}
      <div
        className="relative -mx-4 mb-12 overflow-hidden px-4 py-14 text-left sm:-mx-6 sm:px-8 lg:-mx-8"
        style={{ backgroundColor: '#1E3777' }}
      >
        <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: '#F07A22' }} />
        <p className="text-xs font-bold uppercase tracking-[0.3em] mb-4" style={{ color: '#F07A22' }}>Community</p>
        <h1 className="mb-4 break-words text-3xl font-bold text-white sm:text-4xl md:text-5xl">Pen Library Book Club</h1>
        <p className="max-w-xl text-base leading-relaxed text-white/70">
          Read. Discuss. Grow together. Join for book discussions, recommendations and
          community events.
        </p>
        <a href="#join" className="mt-7 inline-block rounded-none px-7 py-3.5 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#F07A22' }}>
          Join the Book Club
        </a>
      </div>

      {/* Member benefits */}
      <h2 className="mb-6 border-l-4 pl-3 text-left text-xl font-bold uppercase tracking-[0.12em] text-charcoal" style={{ borderColor: '#F07A22' }}>Member Benefits</h2>
      <div className="mb-14 grid gap-5 md:grid-cols-3">
        {FEATURES.map((f, i) => (
          <div key={i} className="min-w-0 border border-[#EBEBEB] p-6 text-left sm:p-7">
            <div className="mb-4" style={{ color: '#F07A22' }}>{f.icon}</div>
            <h3 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-2">{f.title}</h3>
            <p className="text-sm text-charcoal/60 leading-relaxed">{f.body}</p>
          </div>
        ))}
      </div>

      {/* Join form */}
      <div id="join" className="mb-14 max-w-2xl border border-[#EBEBEB] p-6 text-left sm:p-8">
        <h2 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-1">Join the Book Club</h2>
        <p className="text-sm text-charcoal/50 mb-6">Get updates on monthly reads, events and discussions.</p>
        {joined ? (
          <p className="text-green-700 font-semibold text-sm">You&apos;re on the list — watch your inbox.</p>
        ) : (
          <form onSubmit={handleJoin} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <input
              type="email"
              value={joinEmail}
              onChange={e => setJoinEmail(e.target.value)}
              placeholder="Your email address"
              aria-label="Email address"
              className="min-w-0 flex-1 rounded-none border border-[#EBEBEB] px-4 py-3 text-sm transition-colors focus:border-charcoal/40 focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={joining}
              className="shrink-0 rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:opacity-50" aria-busy={joining}
              style={{ backgroundColor: '#F07A22' }}
            >
              {joining ? 'Joining…' : 'Join via Email'}
            </button>
            <a
              href={whatsapp_community_url || 'https://wa.me/'}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-none px-6 py-3 text-center text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: '#25D366' }}
            >
              Join WhatsApp
            </a>
          </form>
        )}
      </div>

      {/* Next event + schedule */}
      <div className="max-w-4xl">
        <h2 className="mb-6 border-l-4 pl-3 text-left text-xl font-bold uppercase tracking-[0.12em] text-charcoal" style={{ borderColor: '#F07A22' }}>Next Event</h2>

        {loading ? (
          <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading club schedule">
            <div className="h-44 animate-pulse bg-[#F5F5F5]" />
            <div className="h-32 animate-pulse bg-[#F5F5F5]" />
          </div>
        ) : !nextMeeting ? (
          <div className="border border-dashed border-[#EBEBEB] p-8 text-left sm:p-10">
            <h3 className="mb-2 font-bold text-charcoal">No upcoming meetings scheduled</h3>
            <p className="mb-6 max-w-md text-sm leading-relaxed text-charcoal/55">
              Join the Book Club and we will email you when the next discussion or event is announced.
            </p>
            <a href="#join" className="inline-block rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#F07A22' }}>
              Join the Book Club
            </a>
          </div>
        ) : (
          <>
            <div className="border-2 p-6 text-left sm:p-8" style={{ borderColor: '#1E3777' }}>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: '#F07A22' }}>
                {MEETING_TYPE_LABELS[nextMeeting.type] ?? nextMeeting.type} ·{' '}
                {new Date(nextMeeting.date).toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })}
                {nextMeeting.time ? ` · ${nextMeeting.time}` : ''}
              </p>
              <h3 className="mb-2 break-words text-2xl font-bold text-charcoal">{nextMeeting.title}</h3>
              {nextMeeting.description && <p className="mb-3 max-w-2xl text-sm leading-relaxed text-charcoal/60">{nextMeeting.description}</p>}
              {nextMeeting.bookTitle && (
                <p className="mb-3 text-sm text-charcoal/55">Reading: <span className="font-semibold text-charcoal">{nextMeeting.bookTitle}</span></p>
              )}
              {nextMeeting.location && (
                <p className="mb-5 break-words text-sm text-charcoal/55">
                  {nextMeeting.location.startsWith('http') ? 'Online event' : nextMeeting.location}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <a href="#join" className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#F07A22' }}>
                  Join the Book Club
                </a>
                {(nextMeeting.location ?? '').startsWith('http') && (
                  <a href={nextMeeting.location} target="_blank" rel="noopener noreferrer" className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#1E3777' }}>
                    Join Online
                  </a>
                )}
                {user && (
                  <button
                    onClick={() => handleRSVP(nextMeeting.id)}
                    disabled={!!rsvpedIds[nextMeeting.id] || rsvping === nextMeeting.id}
                    className="rounded-none border border-[#EBEBEB] px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-charcoal transition-colors disabled:opacity-60"
                  >
                    {rsvpedIds[nextMeeting.id] ? 'RSVP\'d' : rsvping === nextMeeting.id ? 'RSVPing…' : 'RSVP'}
                  </button>
                )}
              </div>
            </div>

            {laterMeetings.length > 0 && (
              <>
                <h3 className="mb-5 mt-12 text-left text-base font-bold uppercase tracking-[0.12em] text-charcoal">More Upcoming</h3>
                <div className="space-y-4">{laterMeetings.map(meetingCard)}</div>
              </>
            )}
          </>
        )}

        {/* Past meetings gallery */}
        {!loading && (
          <>
            <h3 className="mb-5 mt-12 text-left text-base font-bold uppercase tracking-[0.12em] text-charcoal">Past Meetings</h3>
            {past.length === 0 ? (
              <div className="border border-dashed border-[#EBEBEB] p-8 text-left">
                <p className="mb-5 text-sm leading-relaxed text-charcoal/55">
                  No past meetings to show yet. Join the club to be part of the next one.
                </p>
                <a href="#join" className="inline-block rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90" style={{ backgroundColor: '#1E3777' }}>
                  Join the Book Club
                </a>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {past.map(meeting => (
                  <div key={meeting.id} className="min-w-0 border border-[#EBEBEB] p-5 text-left">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-widest" style={{ color: '#F07A22' }}>
                      {new Date(meeting.date).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </p>
                    <h4 className="mb-1 break-words font-bold text-charcoal">{meeting.title}</h4>
                    {meeting.bookTitle && <p className="text-sm text-charcoal/55">Reading: {meeting.bookTitle}</p>}
                    {meeting.description && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-charcoal/55">{meeting.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* CTA */}
      <div
        className="-mx-4 mt-16 px-4 py-14 text-left sm:-mx-6 sm:px-8 lg:-mx-8"
        style={{ backgroundColor: '#1E3777' }}
      >
        <h2 className="text-2xl font-bold text-white mb-3">Starting a reading circle?</h2>
        <p className="mb-8 max-w-md text-sm leading-relaxed text-white/70">
          Talk to us about book recommendations and discussion support for your group.
        </p>
        <a
          href={`mailto:${email}`}
          className="inline-block rounded-none px-8 py-3.5 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#F07A22' }}
        >
          Contact Us
        </a>
      </div>
    </div>
  )
}
