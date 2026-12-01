/**
 * FORMATO DE SOLICITUD DE VACACIONES
 * Reproduce el formato de la empresa: franjas decorativas, logotipo, datos del trabajador,
 * tabla de días (correspondientes, tomados, solicitados y pendientes), fechas y firma.
 */
import type { Colaborador, Empresa, Vacacion } from '../types'
import { addDays, esFestivo, fmtFechaLarga, nombreCompleto, parseISO, periodoVacacional } from './utils'
import { logoHtml } from './plantillas'

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Siguiente día hábil (lunes a viernes, sin días de descanso obligatorio) después de la fecha. */
export function diaRegreso(fechaFin: string) {
  let d = addDays(fechaFin, 1)
  while ([0, 6].includes(parseISO(d).getDay()) || esFestivo(d)) d = addDays(d, 1)
  return d
}

/** Datos del cálculo que van en la tabla del formato. */
export function datosSolicitud(c: Colaborador, v: Vacacion, todas: Vacacion[]) {
  const p = periodoVacacional(c.fechaIngreso)
  // Días ya tomados en el periodo vigente, sin contar esta misma solicitud
  const tomados = todas
    .filter((x) => x.colaboradorId === c.id && x.id !== v.id && x.estatus === 'Aprobada' && x.fechaInicio >= p.inicio && x.fechaInicio <= p.fin)
    .reduce((s, x) => s + x.dias, 0)
  return { periodo: p, desde: p.inicio, hasta: p.fin, correspondientes: p.dias, tomados, solicitados: v.dias, pendientes: p.dias - tomados - v.dias, regreso: diaRegreso(v.fechaFin) }
}

export function htmlSolicitudVacaciones(c: Colaborador, v: Vacacion, e: Empresa, todas: Vacacion[], boton = true) {
  const d = datosSolicitud(c, v, todas)
  const empresaTxt = esc((e.nombre || e.razonSocial).toUpperCase())
  const celda = (x: string | number) => `<td class="v">${esc(x)}</td>`
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Solicitud de vacaciones · ${esc(nombreCompleto(c))}</title>
<style>
@page{size:letter;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#e5e7eb;font-family:Calibri,'Segoe UI',Arial,sans-serif;color:#111}
.hoja{position:relative;width:816px;min-height:1056px;margin:20px auto;background:#fff;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.15);padding:150px 96px 140px}
.deco{position:absolute;pointer-events:none}
.logo{position:absolute;top:38px;right:70px;display:flex;align-items:center;gap:10px}
.logo .nom{font-weight:800;color:#064467;font-size:18px;line-height:1.05;letter-spacing:.3px}
h1{text-align:center;font-size:16px;font-weight:700;margin:0 0 34px;letter-spacing:.3px}
.intro{text-align:center;font-size:15px;margin:0 0 34px}.intro b{color:#64a42f;font-size:16px;letter-spacing:.3px}
.campo{display:flex;align-items:flex-end;gap:8px;font-weight:700;font-size:15px;margin-bottom:30px}
.campo .linea{flex:1;border-bottom:1.3px solid #111;font-weight:400;padding:0 6px 2px;min-height:22px}
.campo.nombre{display:block}.campo.nombre .linea{display:block;margin-top:14px}
table{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0 46px}
td{border:1px solid #111;padding:3px 6px;height:24px;vertical-align:top}
td.v{text-align:center;font-weight:700;color:#064467;vertical-align:middle}
tr.sep td{background:#d9ead3;height:10px;padding:0}
.firma .linea{text-align:center}
.pie{font-size:15px;font-weight:700}
.barra{position:sticky;top:0;z-index:5;text-align:center;background:#064467;padding:10px}
.barra button{background:#7CC142;color:#03253a;border:0;border-radius:6px;padding:9px 18px;font-weight:700;font-size:14px;cursor:pointer}
@media print{body{background:#fff}.barra{display:none}.hoja{margin:0;box-shadow:none}}
</style></head><body>
${boton ? '<div class="barra"><button onclick="print()">Imprimir / Guardar como PDF</button></div>' : ''}
<div class="hoja">
  <svg class="deco" style="top:0;left:0" width="816" height="210" viewBox="0 0 816 210" aria-hidden="true">
    <path d="M0 0 H816 V22 C620 60 420 30 250 80 C150 108 70 140 0 160 Z" fill="#9bd14b"/>
    <path d="M-20 175 L150 5 L178 5 L8 175 Z" fill="#0f4d47"/>
    <path d="M10 205 L210 5 L238 5 L38 205 Z" fill="#1f9a85"/>
    <path d="M-10 130 L120 0 L136 0 L6 130 Z" fill="#0f4d47" opacity=".85"/>
  </svg>
  <svg class="deco" style="bottom:0;right:0" width="300" height="230" viewBox="0 0 300 230" aria-hidden="true">
    <path d="M300 40 L300 70 L140 230 L110 230 Z" fill="#0f4d47"/>
    <path d="M300 95 L300 125 L195 230 L165 230 Z" fill="#1f9a85"/>
    <path d="M300 150 L300 230 L220 230 Z" fill="#1f9a85" opacity=".9"/>
  </svg>
  <div class="logo">${logoHtml(e, 54)}<div class="nom">${empresaTxt}</div></div>

  <h1>SOLICITUD DE VACACIONES</h1>
  <p class="intro">Solicito el período de vacaciones correspondiente a las políticas internas de <b>${empresaTxt}</b></p>

  <div class="campo nombre">Nombre completo del trabajador:<span class="linea">${esc(nombreCompleto(c))}</span></div>
  <div class="campo">Puesto:<span class="linea">${esc(c.puesto)}</span></div>
  <div class="campo">Departamento:<span class="linea">${esc(c.departamento)}</span></div>

  <table>
    <colgroup><col style="width:28%"><col style="width:22%"><col style="width:28%"><col style="width:22%"></colgroup>
    <tr><td colspan="2">Fecha de Ingreso</td><td colspan="2" class="v">${esc(fmtFechaLarga(c.fechaIngreso))}</td></tr>
    <tr><td colspan="2">Periodo de Vacaciones</td><td colspan="2" class="v">${esc(fmtFechaLarga(d.desde))} al ${esc(fmtFechaLarga(d.hasta))}${d.periodo.anios < 1 ? '<br><span style="font-weight:400;font-size:12px">(primer año de servicio, aún sin días generados)</span>' : ''}</td></tr>
    <tr><td colspan="2">Días correspondientes a este periodo</td><td colspan="2" class="v">${d.correspondientes}</td></tr>
    <tr class="sep"><td colspan="4"></td></tr>
    <tr><td colspan="2">- Días tomados anticipadamente</td>${celda(d.tomados).replace('<td', '<td colspan="2"')}</tr>
    <tr><td colspan="2">- Número de días solicitados</td>${celda(d.solicitados).replace('<td', '<td colspan="2"')}</tr>
    <tr><td colspan="2">= Días Pendientes</td><td colspan="2" class="v">${d.pendientes < 0 ? `${d.pendientes} <span style="font-weight:400;font-size:12px">(${-d.pendientes} día${d.pendientes === -1 ? '' : 's'} anticipado${d.pendientes === -1 ? '' : 's'})</span>` : d.pendientes}</td></tr>
    <tr class="sep"><td colspan="4"></td></tr>
    <tr><td>Inicio de vacaciones el día:</td>${celda(fmtFechaLarga(v.fechaInicio))}<td>Término de vacaciones el día:</td>${celda(fmtFechaLarga(v.fechaFin))}</tr>
    <tr><td colspan="3">Día de regreso de vacaciones</td>${celda(fmtFechaLarga(d.regreso))}</tr>
  </table>

  <div class="campo firma">Firma:<span class="linea">&nbsp;</span></div>
  <div class="pie">Fecha de solicitud: <span style="font-weight:400">${esc(fmtFechaLarga(v.fechaSolicitud))}</span></div>
</div></body></html>`
}

export function imprimirSolicitudVacaciones(c: Colaborador, v: Vacacion, e: Empresa, todas: Vacacion[]) {
  const w = window.open('', '_blank')
  if (!w) return alert('Permite las ventanas emergentes para imprimir la solicitud.')
  w.document.write(htmlSolicitudVacaciones(c, v, e, todas))
  w.document.close()
}
