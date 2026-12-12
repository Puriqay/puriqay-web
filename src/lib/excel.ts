import * as XLSX from 'xlsx';

export type CeldaExcel = string | number | boolean | null | undefined;

export function descargarExcel(
  nombreArchivo: string,
  encabezados: string[],
  filas: CeldaExcel[][],
  nombreHoja = 'Reporte',
) {
  const hoja = XLSX.utils.aoa_to_sheet([encabezados, ...filas]);
  const libro = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(libro, hoja, nombreHoja.slice(0, 31));

  const archivo = nombreArchivo.toLowerCase().endsWith('.xlsx')
    ? nombreArchivo
    : `${nombreArchivo}.xlsx`;

  XLSX.writeFile(libro, archivo);
}