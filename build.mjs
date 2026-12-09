import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('.', import.meta.url).pathname);
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.cpSync(srcDir, distDir, { recursive: true });

// Also verify every file listed in sw.js CORE_ASSETS exists in dist/
const swText = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf8');
const match = swText.match(/CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
if (match) {
  const entries = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const rel of entries) {
    if (rel === './') continue;
    const p = path.join(distDir, rel.replace(/^\.\//, ''));
    if (!fs.existsSync(p)) {
      throw new Error(`sw.js references missing file: ${rel}`);
    }
  }
}

// Build single-file standalone preview HTML (inlines CSS & flattened ES module graph in topo order)
const css = fs.readFileSync(path.join(srcDir, 'styles/app.css'), 'utf8');
const faviconB64 = fs.readFileSync(path.join(srcDir, 'icons/favicon.png')).toString('base64');

const moduleOrder = [
  'js/domain/models.js',
  'js/domain/dateUtils.js',
  'js/domain/passwordHasher.js',
  'js/domain/attendanceCalculator.js',
  'js/domain/holidaySyncService.js',
  'js/domain/timetableImporter.js',
  'js/domain/accountBackup.js',
  'js/domain/exportUtils.js',
  'js/domain/supabaseClient.js',
  'js/data/store.js',
  'js/icons.js',
  'js/ui/components.js',
  'js/ui/loginView.js',
  'js/ui/dashboardView.js',
  'js/ui/subjectsView.js',
  'js/ui/subjectDetailView.js',
  'js/ui/calendarView.js',
  'js/ui/timetableImportView.js',
  'js/ui/weeklyTimetableView.js',
  'js/ui/profileView.js',
  'js/main.js',
];

const bundledJs = moduleOrder
  .map((rel) => {
    const raw = fs.readFileSync(path.join(srcDir, rel), 'utf8');
    const stripped = raw
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
      .replace(/^\s*export\s+(?=(async\s+)?function|const|let|class)/gm, '');
    return `// --- ${rel} ---\n${stripped}`;
  })
  .join('\n\n');

const rawHtml = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const standaloneHtml = rawHtml
  .replace('<link rel="manifest" href="./manifest.webmanifest" />', '')
  .replace('<link rel="apple-touch-icon" sizes="180x180" href="./icons/apple-touch-icon.png" />', '')
  .replace('<link rel="icon" type="image/png" href="./icons/favicon.png" />', () => `<link rel="icon" type="image/png" href="data:image/png;base64,${faviconB64}" />`)
  .replace('<link rel="stylesheet" href="./styles/app.css" />', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./js/main.js"></script>', () => `<script type="module">\n${bundledJs}\n</script>`);

fs.writeFileSync(path.join(distDir, 'campuspulse-standalone.html'), standaloneHtml, 'utf8');
console.log(`Built PWA dist/ and dist/campuspulse-standalone.html (${standaloneHtml.length} bytes)`);
