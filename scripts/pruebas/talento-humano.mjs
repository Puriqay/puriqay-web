// Prueba de punta a punta de Talento Humano: usa la app en un navegador, con varias
// cuentas a la vez, contra un Supabase LOCAL real (login, permisos y funciones de la base).
//
// Necesita la app corriendo contra un Supabase local recién reiniciado con el seed del
// repo del backend (`supabase db reset`), porque modifica sus datos. Se niega a correr si
// la app apunta a otro servidor. Uso:
//
//   npm run prueba:talento
//
// Variables opcionales: PRUEBAS_URL (por defecto http://127.0.0.1:5173), PRUEBAS_PASSWORD,
// PRUEBAS_ANCHO (390 para celular) y PRUEBAS_CAPTURAS (carpeta donde guardar imágenes).
import { chromium } from 'playwright';
import { join } from 'node:path';

const URL_APP = process.env.PRUEBAS_URL || 'http://127.0.0.1:5173';
const PASSWORD = process.env.PRUEBAS_PASSWORD || 'Puriqay-Prueba-2026';
const ANCHO = Number(process.env.PRUEBAS_ANCHO || 1366);
const HOY = 'Baño y paseo de perritos', PASADA = 'Campaña de adopción', FUTURA = 'Limpieza de playa';
const J_HOY = '5eed2000-0000-0000-0000-000000000001', J_FUTURA = '5eed2000-0000-0000-0000-000000000003';
const SOFIA = 'Sofía Castillo', XIMENA = 'Ximena Gutiérrez', OSCAR = 'Óscar Paredes';
const ID_SOFIA = '5eed0000-0000-0000-0000-00000000000c';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
let fallos = 0;
const errores = [];
const revisar = (nombre, bien, detalle = '') => {
  if (!bien) fallos++;
  console.log(`[${bien ? 'ok' : 'XX'}] ${nombre}${bien || !detalle ? '' : `\n       ${detalle}`}`);
};

// Entra con una cuenta. `api` guarda a qué Supabase llama la app y con qué credenciales.
async function entrar(cuenta) {
  const contexto = await browser.newContext({
    viewport: { width: ANCHO, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima', serviceWorkers: 'block',
  });
  const page = await contexto.newPage();
  page.setDefaultTimeout(8000);
  const api = {};
  await page.route(/\/(auth|rest)\/v1\//, ruta => {
    const pedido = ruta.request(), { origin, hostname } = new URL(pedido.url());
    if (!['127.0.0.1', 'localhost'].includes(hostname)) {
      console.error(`La app apunta a ${hostname}: esta prueba solo corre contra un Supabase local.`);
      process.exit(2);
    }
    const h = pedido.headers();
    Object.assign(api, { origin, apikey: h.apikey, authorization: h.authorization });
    return ruta.continue();
  });
  page.on('pageerror', e => errores.push(`${cuenta}: ${e.message}`));
  page.on('response', r => {
    if (r.status() >= 400 && /\/(auth|rest)\/v1\//.test(r.url())) errores.push(`${cuenta}: HTTP ${r.status()} ${new URL(r.url()).pathname}`);
  });
  await page.goto(URL_APP + '/');
  await page.fill('input[type="email"]', `${cuenta}@puriqay.test`);
  await page.fill('input[type="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/dashboard/**');
  await page.locator('h1').first().waitFor();
  return { page, api };
}

const ir = (page, direccion) => page.goto(`${URL_APP}/dashboard/${direccion}`);
const aviso = (page, texto) => page.getByText(texto).first().waitFor();
const captura = async (page, nombre) => {
  if (process.env.PRUEBAS_CAPTURAS) await page.screenshot({ path: join(process.env.PRUEBAS_CAPTURAS, `${nombre}-${ANCHO}.png`) });
};

// ── Pantalla "Control de asistencias" ──
const fila = (page, nombre) => page.locator('button[aria-pressed]', { hasText: nombre });
async function elegir(page, jornada, nombre) {
  await page.locator('#th-jornada option', { hasText: jornada }).first().waitFor({ state: 'attached' });
  const valor = await page.locator('#th-jornada option', { hasText: jornada }).first().getAttribute('value');
  await page.selectOption('#th-jornada', valor);
  await page.fill('#th-buscar', nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  await fila(page, nombre).click();
  await page.locator('#th-obs').waitFor();
}
const boton = (page, texto) => page.getByRole('button', { name: texto, exact: true });
const guardar = async (page, estado, nota, hora) => {
  await boton(page, estado).click();
  if (hora) await page.fill('#th-hora', hora);
  await page.fill('#th-obs', nota);
  await boton(page, 'Guardar cambios').click();
};
// Espera a que la fila muestre alguno de los estados y devuelve su texto.
async function espera(page, nombre, patron) {
  await page.waitForFunction(([n, p]) => [...document.querySelectorAll('button[aria-pressed]')]
    .some(b => b.textContent.includes(n) && new RegExp(p).test(b.textContent)), [nombre, patron], { timeout: 8000 });
  return fila(page, nombre).innerText();
}
async function paso(nombre, fn) {
  try { const r = await fn(); revisar(nombre, r !== false, String(r)); }
  catch (e) { revisar(nombre, false, e.message.split('\n').slice(0, 3).join(' ')); }
}

const [gh, ps, sofia, ximena] = await Promise.all(['gh.coord', 'ps.coord', 'voluntario1', 'voluntario3'].map(entrar));

console.log('\n=== Corregir asistencias ===');
await ir(gh.page, 'talento-humano');
await paso('guardar una falta justificada', async () => {
  await elegir(gh.page, HOY, SOFIA);
  await guardar(gh.page, 'Falta justificada', 'Cita médica');
  await espera(gh.page, SOFIA, 'Falta justificada');
});
await paso('un QR posterior la actualiza y dice quién lo escaneó', async () => {
  // El mismo insert que hace "Control de Asistencia" al leer un QR, con la cuenta que escanea.
  const r = await fetch(`${ps.api.origin}/rest/v1/asistencias`, {
    method: 'POST', headers: { apikey: ps.api.apikey, authorization: ps.api.authorization, 'content-type': 'application/json' },
    body: JSON.stringify({ jornada_id: J_HOY, volunteer_id: ID_SOFIA }),
  });
  if (!r.ok) throw new Error(`escanear: ${r.status} ${await r.text()}`);
  await boton(gh.page, 'Actualizar').click();
  await espera(gh.page, SOFIA, 'QR.*(Asistió|Tardanza)');
  await gh.page.getByText(/QR escaneado por Jorge Flores/).waitFor();
});
await paso('corregir la hora conserva el QR y quién lo escaneó', async () => {
  await guardar(gh.page, 'Asistió', 'Llegó a tiempo', '09:05');
  await espera(gh.page, SOFIA, '09:05 hrs · QR.*Asistió');
  await gh.page.getByText(/QR escaneado por Jorge Flores/).waitFor();
  await gh.page.getByText(/Hora corregida por Andrés Quispe/).waitFor();
  await captura(gh.page, 'correccion');
});
await paso('quitar la asistencia recupera la justificación', async () => {
  await boton(gh.page, 'Quitar asistencia').click();
  await boton(gh.page, 'Sí, quitar asistencia').click();
  await espera(gh.page, SOFIA, 'Falta justificada');
  await boton(gh.page, 'Quitar falta').waitFor();
  return await gh.page.inputValue('#th-obs') === 'Cita médica';
});
await paso('quitar la falta la devuelve al estado de su inscripción', async () => {
  await boton(gh.page, 'Quitar falta').click();
  await boton(gh.page, 'Sí, quitar falta').click();
  await espera(gh.page, SOFIA, 'Pendiente|Falta injustificada');
  await gh.page.getByText('Se quitó la falta.').first().waitFor();
  return await boton(gh.page, 'Quitar falta').count() === 0;
});

console.log('\n=== Lo que ve cada persona ===');
await paso('la falta justificada le aparece como Justificado y sin horas', async () => {
  await elegir(gh.page, PASADA, XIMENA);
  await guardar(gh.page, 'Falta justificada', 'Nota interna');
  await boton(gh.page, 'Sí, quitar asistencia').click();
  await espera(gh.page, XIMENA, 'Falta justificada');
  await ir(ximena.page, 'mis-asistencias');
  const tarjeta = ximena.page.locator('article', { hasText: PASADA });
  await tarjeta.waitFor();
  const cuerpo = await ximena.page.locator('body').innerText();
  return /Justificado/.test(await tarjeta.innerText()) && !cuerpo.includes('Nota interna');
});
await paso('quitar esa falta le devuelve la asistencia', async () => {
  await boton(gh.page, 'Quitar falta').click();
  await boton(gh.page, 'Sí, quitar falta').click();
  await espera(gh.page, XIMENA, 'QR.*(Asistió|Tardanza)');
  await ir(ximena.page, 'mis-asistencias');
  await ximena.page.locator('article', { hasText: PASADA }).getByText('Asistió').waitFor();
});

console.log('\n=== Reprogramar una jornada ===');
await paso('avisa, borra los "No asistiré" y conserva los inscritos', async () => {
  // gh.coord avisó que no iría (seed); deja su detalle abierto mientras se cambia la fecha.
  await ir(gh.page, `proximas-jornadas/jornada/${J_FUTURA}`);
  await boton(gh.page, 'Inscribirme').waitFor();
  await ir(ps.page, 'jornadas');
  const tarjeta = ps.page.locator('article, li, tr, div').filter({ hasText: FUTURA }).filter({ has: ps.page.getByLabel('Opciones de la jornada') }).last();
  await tarjeta.getByLabel('Opciones de la jornada').click();
  await ps.page.getByRole('menuitem', { name: 'Editar' }).click();
  const fecha = ps.page.locator('#j-fecha').last();
  const nueva = new Date(new Date(await fecha.inputValue() + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
  await fecha.fill(nueva);
  await ps.page.getByText('Al cambiar la fecha se borran').waitFor();
  await captura(ps.page, 'reprogramar');
  await ps.page.getByRole('button', { name: /Guardar/ }).last().click();
  await aviso(ps.page, '¡Jornada actualizada!');
  await ir(sofia.page, `proximas-jornadas/jornada/${J_FUTURA}`);
  await sofia.page.locator('h1').first().waitFor();
  await sofia.page.waitForTimeout(800);
  return await boton(sofia.page, 'Inscribirme').count() === 0;
});
await paso('responder con el detalle viejo abierto no confirma en falso; al segundo intento sí', async () => {
  await boton(gh.page, 'Inscribirme').click();
  await aviso(gh.page, 'No se guardó tu respuesta porque la jornada cambió');
  await gh.page.waitForTimeout(800);
  await boton(gh.page, 'Inscribirme').click();
  await aviso(gh.page, '¡Listo! Te inscribiste a la jornada.');
});

console.log('\n=== Resumen e incidencias ===');
await paso('"Por Voluntario" carga; las cuentas inactivas solo al buscarlas', async () => {
  await ir(gh.page, 'talento-humano');
  await gh.page.getByRole('button', { name: 'Por Voluntario' }).click();
  const buscar = gh.page.getByLabel('Buscar voluntario');
  await buscar.waitFor();
  const total = Number((await gh.page.getByText(/\d+ voluntarios/).innerText()).match(/(\d+) voluntarios/)[1]);
  await buscar.fill('oscar');
  const oscar = fila(gh.page, OSCAR);
  await oscar.waitFor();
  return total === 13 && /Inactiva/.test(await oscar.innerText());
});
await paso('registrar y resolver una incidencia', async () => {
  await gh.page.getByRole('button', { name: 'Registrar incidencia' }).click();
  const persona = gh.page.locator('#inc-voluntario');
  await persona.locator('option', { hasText: 'Sofía' }).waitFor({ state: 'attached' });
  const opciones = await persona.locator('option').allInnerTexts();
  await persona.selectOption(ID_SOFIA);
  await gh.page.fill('#inc-detalle', 'Llegó tarde al punto de encuentro');
  await boton(gh.page, 'Guardar incidencia').click();
  await aviso(gh.page, 'Incidencia registrada.');
  await gh.page.getByRole('button', { name: 'Resuelta', exact: true }).click();
  await gh.page.fill('#th-inc-nota', 'Se conversó con ella');
  await boton(gh.page, 'Actualizar incidencia').click();
  await aviso(gh.page, 'Incidencia actualizada.');
  await gh.page.getByText('Pendiente → Resuelta').waitFor();
  return /Óscar.*inactiva/.test(opciones.at(-1));
});

console.log('\n=== Permisos ===');
await paso('coordinación de TI mira, pero no corrige', async () => {
  const { page } = await entrar('ti.coord');
  await ir(page, 'talento-humano');
  await elegir(page, PASADA, XIMENA);
  const cuerpo = await page.locator('body').innerText();
  return await boton(page, 'Guardar cambios').count() === 0 && await boton(page, 'Quitar asistencia').count() === 0 && !cuerpo.includes('DNI:');
});
await paso('un voluntario y otras áreas no entran al módulo', async () => {
  for (const { page } of [sofia, ps]) {
    await ir(page, 'talento-humano');
    await page.waitForURL('**/dashboard/inicio');
  }
});

revisar('sin errores de la app ni de la base', errores.length === 0, errores.join('\n       '));
await browser.close();
console.log(fallos ? `\n${fallos} PRUEBA(S) FALLARON` : '\nTODO CORRECTO');
process.exit(fallos ? 1 : 0);
