'use client'
import Image from 'next/image'
import { useAuth } from '../context/AuthContext'

export default function AuthButton() {
  const { user, loading, loginWithGoogle, logout } = useAuth()

  if (loading) {
    return (
      <button className="rounded-none px-4 py-2 border border-[#EBEBEB] text-xs text-charcoal/40 cursor-default" aria-busy="true">
        Loading…
      </button>
    )
  }

  if (!user) {
    return (
      <div className="max-w-[240px] text-left">
        <button
          onClick={loginWithGoogle}
          className="w-full rounded-none px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white transition-opacity hover:opacity-90 sm:w-auto"
          style={{ backgroundColor: '#1E3777' }}
        >
          Sign in
        </button>
        <p className="mt-2 text-xs leading-relaxed text-charcoal/60">
          Sign in to track orders and save wishlist.
        </p>
        <p className="mt-1 text-xs leading-relaxed text-charcoal/45">
          You can also check out as a guest, no account needed.
        </p>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {user.photoURL && (
        <Image src={user.photoURL} alt="avatar" width={28} height={28} className="rounded-full" />
      )}
      <button
        onClick={logout}
        className="rounded-none px-4 py-2 border border-[#EBEBEB] text-xs font-bold uppercase tracking-wide text-charcoal hover:border-[#F07A22] hover:text-[#F07A22] transition-colors"
      >
        Sign Out
      </button>
    </div>
  )
}
