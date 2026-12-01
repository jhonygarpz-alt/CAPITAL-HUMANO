// Clasificación automática de documentos del expediente por el nombre del archivo.

/** Reglas para reconocer el tipo de documento por el nombre del archivo. */
const REGLAS: [string, RegExp][] = [
  ['INE / Identificación', /\b(ine|ife|credencial|identificacion|pasaporte|licencia)\b/],
  ['CURP', /\bcurp\b/],
  ['Acta de nacimiento', /\b(acta|act|nac)\b|nacimiento/],
  ['Comprobante de domicilio', /domicilio|\b(cfe|luz|agua|telmex|predial|izzi|totalplay)\b/],
  ['Constancia RFC', /\b(rfc|csf)\b|situacion fiscal|constancia fiscal/],
  ['Número de Seguro Social', /\b(imss|nss)\b|seguro social/],
  ['Comprobante de estudios', /estudio|titulo|certificado|cedula|kardex|diploma|boleta/],
  ['Solicitud de empleo / CV', /\bcv\b|curriculum|solicitud/],
  ['Fotografía', /\b(foto|fotografia|retrato|selfie)\b/],
]

/** Tipos detectados en el nombre, en el orden en que aparecen (el primero es el principal). */
export function clasificarArchivo(nombre: string): string[] {
  const n = nombre.replace(/\.[^.]+$/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_\-.()[\]]+/g, ' ')
  return REGLAS.map(([tipo, re]) => ({ tipo, i: n.search(re) })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i).map((x) => x.tipo)
}
