export const fDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

export const fDateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/** "hace 5 min", "hace 3 h", "ayer", "hace 4 días". */
export function rel(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export function dur(ms: number): string {
  const t = Math.floor(ms / 60000)
  const d = Math.floor(t / 1440)
  const h = Math.floor((t % 1440) / 60)
  const mi = t % 60
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${mi} min`
  return `${mi} min`
}

export function tiempoResolucion(c: { estado: string; created_at: string; updated_at: string }): string {
  if (c.estado !== 'resuelto') return '—'
  return dur(new Date(c.updated_at).getTime() - new Date(c.created_at).getTime())
}

/* ── Tiempo laboral (Financiero) ─────────────────────────────────────────────
   Solo cuenta lunes a viernes de 8:00 a 17:00, hora de Colombia, sin festivos.
   El almuerzo se cuenta (jornada de 9 h). Colombia no tiene horario de verano:
   siempre es UTC-5, así que el resultado no depende de la zona del navegador. */

const HORA_INICIO = 8
const HORA_FIN = 17
const BOGOTA_OFFSET = -5 * 3600000
const DIA = 86400000

/** Domingo de Pascua (algoritmo gregoriano anónimo). Devuelve ms UTC a medianoche. */
function pascua(y: number): number {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1
  return Date.UTC(y, mes - 1, dia)
}

/** Ley Emiliani: si no cae lunes, pasa al lunes siguiente. */
const alLunes = (t: number) => { const wd = new Date(t).getUTCDay(); return wd === 1 ? t : t + ((8 - wd) % 7) * DIA }

const festivosCache = new Map<number, Set<number>>()

/** Festivos de Colombia del año, como ms UTC a medianoche. */
function festivos(y: number): Set<number> {
  const hit = festivosCache.get(y)
  if (hit) return hit
  const f = (m: number, d: number) => Date.UTC(y, m - 1, d)
  const p = pascua(y)
  const s = new Set<number>([
    // Fijos
    f(1, 1), f(5, 1), f(7, 20), f(8, 7), f(12, 8), f(12, 25),
    // Trasladables al lunes
    alLunes(f(1, 6)), alLunes(f(3, 19)), alLunes(f(6, 29)), alLunes(f(8, 15)),
    alLunes(f(10, 12)), alLunes(f(11, 1)), alLunes(f(11, 11)),
    // Según la Pascua
    p - 3 * DIA,          // Jueves Santo
    p - 2 * DIA,          // Viernes Santo
    p + 43 * DIA,         // Ascensión (lunes)
    p + 64 * DIA,         // Corpus Christi (lunes)
    p + 71 * DIA,         // Sagrado Corazón (lunes)
  ])
  festivosCache.set(y, s)
  return s
}

function esHabil(diaUTC: number): boolean {
  const wd = new Date(diaUTC).getUTCDay()
  if (wd === 0 || wd === 6) return false
  return !festivos(new Date(diaUTC).getUTCFullYear()).has(diaUTC)
}

/** Milisegundos laborales entre dos instantes. */
export function msLaborales(desdeIso: string, hastaIso: string): number {
  // Se pasa a "hora de Bogotá" y se trabaja con getters UTC.
  const a = new Date(desdeIso).getTime() + BOGOTA_OFFSET
  const b = new Date(hastaIso).getTime() + BOGOTA_OFFSET
  if (!(b > a)) return 0
  let total = 0
  for (let dia = Math.floor(a / DIA) * DIA; dia < b; dia += DIA) {
    if (!esHabil(dia)) continue
    const ini = Math.max(a, dia + HORA_INICIO * 3600000)
    const fin = Math.min(b, dia + HORA_FIN * 3600000)
    if (fin > ini) total += fin - ini
  }
  return total
}

/** Horas laborales: "21 h 30 min", "45 min"; desde 24 h pasa a días de 24 h: "1 d 6 h". */
export function durHoras(ms: number): string {
  const t = Math.floor(ms / 60000)
  const d = Math.floor(t / 1440)
  const h = Math.floor((t % 1440) / 60)
  const mi = t % 60
  if (d > 0) return h ? `${d} d ${h} h` : `${d} d`
  if (h === 0) return `${mi} min`
  return mi ? `${h} h ${mi} min` : `${h} h`
}

/** Tiempo de resolución en horas laborales (Financiero). */
export function tiempoResolucionLaboral(c: { estado: string; created_at: string; updated_at: string }): string {
  if (c.estado !== 'resuelto') return '—'
  return durHoras(msLaborales(c.created_at, c.updated_at))
}

/** "Jueves 12 de noviembre · 9:07 a. m." */
export function reloj(d = new Date()): string {
  const f = d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    f.charAt(0).toUpperCase() + f.slice(1).replace(',', '') + ' · ' +
    d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
  )
}
