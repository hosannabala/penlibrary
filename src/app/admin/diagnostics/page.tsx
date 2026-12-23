'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type Diagnostics = {
  timestamp: string
  env: Record<string, { present: boolean }>
  supabase: { connection: boolean; booksTable: boolean; latencyMs: number }
  error: string | null
}

function Badge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex min-h-[28px] items-center rounded-none px-2.5 text-xs font-bold ${ok ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
      {label}
    </span>
  )
}

export default function DiagnosticsPage() {
  const [data, setData] = useState<Diagnostics | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch('/api/diagnostics')
      .then(async res => {
        if (!res.ok) throw new Error('forbidden')
        setData(await res.json())
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="min-h-screen bg-offwhite px-4 py-6 sm:px-6">
      <div className="mx-auto w-full max-w-3xl rounded-none border border-beige bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-charcoal">System health check</h1>
            <p className="mt-1 text-sm text-charcoal/60">
              {data ? `Last checked ${new Date(data.timestamp).toLocaleTimeString()}` : 'Supabase and environment status'}
            </p>
          </div>
          <Link href="/admin" className="inline-flex min-h-[44px] items-center rounded-none border border-beige px-4 text-sm font-semibold text-charcoal">
            Back to admin
          </Link>
        </div>

        {loading && <p className="py-10 text-center text-sm text-charcoal/60">Running diagnostics...</p>}
        {failed && (
          <p className="mt-6 rounded-none border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Diagnostics could not run. Sign in to the admin first, then open this page again.
          </p>
        )}

        {data && (
          <>
            <div className={`mt-6 rounded-none border p-4 text-center text-sm font-bold ${!data.error && data.supabase.connection ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
              {!data.error && data.supabase.connection ? 'System operational' : 'Issues detected'}
            </div>

            <h2 className="mt-8 text-base font-bold text-charcoal">Environment</h2>
            <div className="mt-3 divide-y divide-beige rounded-none border border-beige">
              {Object.entries(data.env).map(([key, info]) => (
                <div key={key} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span className="break-all font-mono text-xs text-charcoal sm:text-sm">{key}</span>
                  <Badge ok={info.present} label={info.present ? 'Present' : 'Missing'} />
                </div>
              ))}
            </div>

            <h2 className="mt-8 text-base font-bold text-charcoal">Database</h2>
            <div className="mt-3 divide-y divide-beige rounded-none border border-beige">
              <div className="flex items-center justify-between gap-2 p-3">
                <span className="text-sm text-charcoal">Supabase connection</span>
                <Badge ok={data.supabase.connection} label={data.supabase.connection ? 'Connected' : 'Failed'} />
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <span className="text-sm text-charcoal">Books table</span>
                <Badge ok={data.supabase.booksTable} label={data.supabase.booksTable ? 'Readable' : 'Failed'} />
              </div>
              <div className="flex items-center justify-between gap-2 p-3">
                <span className="text-sm text-charcoal">Latency</span>
                <span className="font-mono text-sm text-charcoal">{data.supabase.latencyMs}ms</span>
              </div>
            </div>

            {data.error && (
              <p className="mt-6 whitespace-pre-wrap break-words rounded-none border border-red-200 bg-red-50 p-4 text-sm text-red-700">{data.error}</p>
            )}

            <button
              onClick={() => window.location.reload()}
              className="mt-8 inline-flex min-h-[44px] w-full items-center justify-center rounded-none bg-charcoal px-4 text-sm font-semibold text-white sm:w-auto"
            >
              Rerun diagnostics
            </button>
          </>
        )}
      </div>
    </div>
  )
}
