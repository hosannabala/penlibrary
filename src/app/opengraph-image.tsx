import { ImageResponse } from 'next/og'

export const runtime = 'edge'
export const alt = 'Pen Library Services — Books that build you.'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const NAVY = '#1E3777'
const TERRA = '#F07A22'

function Book({
  width,
  height,
  color,
  line,
  lean = false,
}: {
  width: number
  height: number
  color: string
  line: string
  lean?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        width,
        height,
        backgroundColor: color,
        paddingTop: 18,
        paddingBottom: 26,
        paddingLeft: 9,
        paddingRight: 9,
        transform: lean ? 'rotate(11deg)' : undefined,
        transformOrigin: 'bottom center',
        marginLeft: lean ? 16 : 0,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', height: 5, backgroundColor: line, opacity: 0.75 }} />
        <div style={{ display: 'flex', height: 5, width: '68%', backgroundColor: line, opacity: 0.55 }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', height: 5, backgroundColor: line, opacity: 0.75 }} />
        <div style={{ display: 'flex', height: 5, width: '68%', backgroundColor: line, opacity: 0.55 }} />
      </div>
    </div>
  )
}

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          backgroundColor: '#FBFAF6',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Left: logo, headline, subtext */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            boxSizing: 'border-box',
            width: 850,
            paddingLeft: 74,
            paddingTop: 40,
            paddingRight: 40,
          }}
        >
          {/* Real logo (transparent PNG, offset to crop its built in padding) */}
          <div style={{ display: 'flex', height: 138, overflow: 'hidden' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://penlibrary.vercel.app/logo.png"
              width={330}
              height={198}
              alt=""
              style={{ marginLeft: -48, marginTop: -34 }}
            />
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              marginTop: 34,
              fontSize: 88,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -1,
              color: NAVY,
            }}
          >
            <div style={{ display: 'flex' }}>Books that</div>
            <div style={{ display: 'flex' }}>
              <span>build&nbsp;</span>
              <span style={{ color: TERRA }}>you.</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              width: 56,
              height: 7,
              backgroundColor: TERRA,
              marginTop: 34,
              marginBottom: 28,
            }}
          />

          <div
            style={{
              display: 'flex',
              width: 690,
              fontSize: 30,
              lineHeight: 1.45,
              color: '#5B6B82',
            }}
          >
            Christian, motivational, leadership and business books delivered across Nigeria.
          </div>
        </div>

        {/* Terracotta edge */}
        <div style={{ display: 'flex', width: 8, backgroundColor: TERRA }} />

        {/* Right: navy panel with the books stack */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            alignItems: 'center',
            boxSizing: 'border-box',
            width: 342,
            backgroundColor: NAVY,
            position: 'relative',
            overflow: 'hidden',
            paddingBottom: 62,
          }}
        >
          <div
            style={{
              display: 'flex',
              position: 'absolute',
              top: -170,
              right: -120,
              width: 340,
              height: 340,
              borderRadius: 999,
              backgroundColor: 'rgba(255,255,255,0.07)',
            }}
          />
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 6,
            }}
          >
            <Book width={44} height={252} color={TERRA} line="#FFFFFF" />
            <Book width={42} height={226} color="#CDE6B8" line={NAVY} />
            <Book width={52} height={278} color="#FFFFFF" line={NAVY} />
            <Book width={44} height={238} color="#4A6FA5" line="#FFFFFF" />
            <Book width={44} height={242} color={TERRA} line="#FFFFFF" lean />
          </div>
          {/* Shelf */}
          <div style={{ display: 'flex', flexDirection: 'column', width: 292 }}>
            <div style={{ display: 'flex', height: 8, backgroundColor: '#FFFFFF' }} />
            <div style={{ display: 'flex', height: 5, backgroundColor: TERRA }} />
          </div>
          <div
            style={{
              display: 'flex',
              width: 258,
              height: 22,
              borderRadius: 999,
              backgroundColor: 'rgba(0,0,0,0.35)',
              marginTop: 14,
            }}
          />
        </div>
      </div>
    ),
    { ...size },
  )
}
