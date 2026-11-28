// Publica `main`: lo sincroniza con GitHub, lo sube y lo despliega a producción.
//
//   npm run publicar
//
// Pasos, y se detiene en el primero que falle:
//   1. Exige estar en `main` y sin cambios sin commitear en archivos versionados
//      (los archivos sin seguimiento, como `.claude/`, no cuentan).
//   2. Trae `origin/main`. Si GitHub tiene commits nuevos (un PR recién fusionado),
//      los integra solo si es un avance directo; si las historias divergen, para.
//   3. Si cambió `package-lock.json`, instala dependencias.
//   4. Comprueba tipos y lint (`tsc -b`, `oxlint`).
//   5. Sube los commits locales a `origin/main` (si los hay).
//   6. Despliega con `scripts/deploy.mjs` (build con `.env` de producción + wrangler).
//   7. Comprueba que app.puriqay.org sirve el build recién subido.
//
// Requiere sesión de wrangler (`npx wrangler login`) y permiso de push al repo.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';

const SITIO = 'https://app.puriqay.org';

function fail(msg) {
  console.error(`\n[publicar] ${msg}`);
  process.exit(1);
}

function paso(msg) {
  console.log(`\n[publicar] ${msg}`);
}

function git(args) {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  if (r.status !== 0) fail(`Falló: git ${args.join(' ')}\n${r.stderr}`);
  return r.stdout.trim();
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: true });
  if (r.status !== 0) fail(`Falló: ${cmd} ${args.join(' ')}`);
}

// 1. Rama y árbol limpio.
const rama = git(['branch', '--show-current']);
if (rama !== 'main') fail(`Estás en la rama "${rama}". Cambia a main (git checkout main) y vuelve a intentar.`);

const cambios = git(['status', '--porcelain', '--untracked-files=no']);
if (cambios) fail(`Hay cambios sin commitear; haz commit o descártalos antes de publicar:\n${cambios}`);

// 2. Sincronizar con GitHub.
paso('Trayendo origin/main...');
git(['fetch', 'origin', 'main']);
const [locales, remotos] = git(['rev-list', '--left-right', '--count', 'main...origin/main']).split(/\s+/).map(Number);

const lockAntes = git(['rev-parse', 'HEAD:package-lock.json']);
if (remotos > 0 && locales > 0) {
  fail(`main y origin/main divergieron (${locales} commit(s) solo aquí, ${remotos} solo en GitHub). Resuélvelo a mano (git pull --rebase) y vuelve a intentar.`);
}
if (remotos > 0) {
  paso(`GitHub tiene ${remotos} commit(s) nuevo(s); integrándolos...`);
  git(['merge', '--ff-only', 'origin/main']);
}

// 3. Dependencias: si el lock cambió con lo integrado, o node_modules es más viejo que el lock.
const lockCambio = lockAntes !== git(['rev-parse', 'HEAD:package-lock.json']);
const instalado = 'node_modules/.package-lock.json';
const desactualizado = !existsSync(instalado) || statSync(instalado).mtimeMs < statSync('package-lock.json').mtimeMs;
if (lockCambio || desactualizado) {
  paso('Las dependencias cambiaron; instalando...');
  run('npm', ['ci']);
}

// 4. Tipos y lint (el build de deploy.mjs vuelve a pasar por tsc, pero mejor fallar antes del push).
paso('Comprobando tipos y lint...');
run('npx', ['tsc', '-b']);
run('npm', ['run', 'lint']);

// 5. Subir a GitHub.
if (locales > 0) {
  paso(`Subiendo ${locales} commit(s) a origin/main...`);
  run('git', ['push', 'origin', 'main']);
} else {
  paso('No hay commits locales por subir; main ya está en GitHub.');
}
const commit = git(['rev-parse', '--short', 'HEAD']);

// 6. Desplegar.
paso(`Desplegando ${commit} a producción...`);
run('node', ['scripts/deploy.mjs']);

// 7. Verificar que el sitio sirve este build.
const local = readFileSync('dist/index.html', 'utf8').match(/assets\/index-[^"]+\.js/)?.[0];
let servido = null;
for (let intento = 0; intento < 5 && servido !== local; intento++) {
  if (intento) await new Promise((r) => setTimeout(r, 3000));
  const html = await fetch(`${SITIO}/?v=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text()).catch(() => '');
  servido = html.match(/assets\/index-[^"]+\.js/)?.[0] ?? null;
}
if (servido !== local) {
  fail(`El despliegue terminó, pero ${SITIO} sirve ${servido ?? 'nada reconocible'} en vez de ${local}. Revísalo en Cloudflare.`);
}
paso(`Listo: ${commit} está en GitHub y en ${SITIO}.`);
