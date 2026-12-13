import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

/** Crisp SVG QR code, drawn as one path. */
export default function QrCode({ value, size = 184, label }: { value: string; size?: number; label: string }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(value)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
    return { d, n }
  }, [value])
  const pad = 3
  return (
    <svg
      width={size}
      height={size}
      viewBox={`${-pad} ${-pad} ${n + pad * 2} ${n + pad * 2}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      style={{ background: '#fff', borderRadius: 12, border: '1px solid var(--line)', display: 'block' }}
    >
      <path d={d} fill="#17201d" />
    </svg>
  )
}
