// Descarga de archivos .xlsx con write-excel-file. La librería se carga recién al pedir
// el archivo, para no sumar su peso a la carga inicial de la app.

export type Hoja = {
  nombre: string;
  columnas: { titulo: string; ancho: number }[];
  filas: (string | number | null | undefined)[][];
};

export async function descargarExcel(nombreArchivo: string, hojas: Hoja[]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(hojas.map(h => ({
    sheet: h.nombre,
    columns: h.columnas.map(c => ({ width: c.ancho })),
    // La fila de títulos queda fija al bajar y lleva el fondo pq-teal-50 de la app.
    stickyRowsCount: 1,
    data: [
      h.columnas.map(c => ({ value: c.titulo, fontWeight: 'bold' as const, backgroundColor: '#E3F4F2' })),
      // Todo va como texto: los celulares conservan el + y los ceros, y un nombre que
      // empiece con "=" no se convierte en fórmula.
      ...h.filas.map(fila => fila.map(v => (v === null || v === undefined || v === '' ? null : { value: String(v) }))),
    ],
  }))).toFile(nombreArchivo);
}

// "Jornada Albergue — 29/11" → "jornada-albergue-29-11.xlsx": sin tildes ni símbolos,
// para que el archivo se abra y se adjunte sin problemas en cualquier sistema.
export const nombreArchivo = (...partes: string[]) =>
  partes.join('-')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80) + '.xlsx';
