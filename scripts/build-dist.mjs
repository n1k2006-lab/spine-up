// Собирает папку dist/ — только те файлы, которые нужны WebView (и GitHub Pages).
// Копирование кроссплатформенное: только стандартные модули Node, без зависимостей.
import { cpSync, rmSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');

const FILES = ['index.html', 'manifest.json', 'sw.js'];
const DIRS = ['css', 'js', 'assets'];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const file of FILES) {
  const src = path.join(root, file);
  if (!existsSync(src)) {
    console.error(`[build:web] Не найден обязательный файл: ${file}`);
    process.exit(1);
  }
  cpSync(src, path.join(dist, file));
}

for (const dir of DIRS) {
  const src = path.join(root, dir);
  if (!existsSync(src)) {
    console.error(`[build:web] Не найдена обязательная папка: ${dir}/`);
    process.exit(1);
  }
  cpSync(src, path.join(dist, dir), { recursive: true });
}

const copied = walk(dist);
const totalKb = copied.reduce((sum, file) => sum + statSync(file).size, 0) / 1024;

console.log(`[build:web] dist/ готова: ${copied.length} файлов, ${totalKb.toFixed(1)} КБ`);
for (const file of copied) {
  const rel = path.relative(dist, file).split(path.sep).join('/');
  console.log(`  ${rel}  ${(statSync(file).size / 1024).toFixed(1)} КБ`);
}
