import type { Colaborador, Vacacion } from '../types'
import { aniosEntre, diasVacacionesLFT, parseISO, toISO, addDays } from './utils'

/** Periodo de un año de servicio: del aniversario `anio` al día anterior del siguiente. */
export function periodoDeAnio(fechaIngreso: string, anio: number) {
  const ing = parseISO(fechaIngreso)
  const inicio = new Date(ing); inicio.setFullYear(ing.getFullYear() + anio)
  const sig = new Date(ing); sig.setFullYear(ing.getFullYear() + anio + 1)
  return { anio, inicio: toISO(inicio), fin: addDays(toISO(sig), -1), dias: diasVacacionesLFT(anio) }
}

export interface PeriodoKardex {
  anio: number
  inicio: string
  fin: string
  /** Días que corresponden en este periodo (generados al cumplir `anio` años) */
  dias: number
  tomados: number
  porAprobar: number
  /** dias − tomados (negativo = días anticipados) */
  saldo: number
  vigente: boolean
}

/** Historial de vacaciones por año de servicio, del ingreso al periodo vigente. */
export function kardexVacaciones(c: Colaborador, vacaciones: Vacacion[], hoyISO = toISO(new Date())): PeriodoKardex[] {
  const propias = vacaciones.filter((v) => v.colaboradorId === c.id)
  const actual = aniosEntre(c.fechaIngreso, hoyISO)
  const lista: PeriodoKardex[] = []
  for (let a = 0; a <= actual; a++) {
    const p = periodoDeAnio(c.fechaIngreso, a)
    const en = (v: Vacacion) => v.fechaInicio >= p.inicio && v.fechaInicio <= p.fin
    const tomados = propias.filter((v) => v.estatus === 'Aprobada' && en(v)).reduce((s, v) => s + v.dias, 0)
    const porAprobar = propias.filter((v) => v.estatus === 'Pendiente' && en(v)).reduce((s, v) => s + v.dias, 0)
    lista.push({ ...p, tomados, porAprobar, saldo: p.dias - tomados, vigente: a === actual })
  }
  return lista
}

export interface Movimiento { v: Vacacion; anio: number; saldoAntes: number; saldoDespues: number }

/** Movimientos aprobados con el saldo antes y después, dentro de su periodo. */
export function movimientosVacaciones(c: Colaborador, vacaciones: Vacacion[]): Movimiento[] {
  const periodos = kardexVacaciones(c, vacaciones)
  const res: Movimiento[] = []
  for (const p of periodos) {
    let saldo = p.dias
    const del = vacaciones.filter((v) => v.colaboradorId === c.id && v.estatus === 'Aprobada' && v.fechaInicio >= p.inicio && v.fechaInicio <= p.fin).sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
    for (const v of del) { res.push({ v, anio: p.anio, saldoAntes: saldo, saldoDespues: saldo - v.dias }); saldo -= v.dias }
  }
  return res
}
