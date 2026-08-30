import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const mustExist = ['index.html','styles.css','config.js','storage.js','api.js','app.js','admin.html','admin.js','server.js','sw.js','manifest.webmanifest','.env.example','.gitignore'];
for (const file of mustExist) if (!fs.existsSync(file)) throw new Error(`Missing required file: ${file}`);

const index = fs.readFileSync('index.html','utf8');
const admin = fs.readFileSync('admin.html','utf8');
const app = fs.readFileSync('app.js','utf8');
const api = fs.readFileSync('api.js','utf8');
const server = fs.readFileSync('server.js','utf8');
const gitignore = fs.readFileSync('.gitignore','utf8');

const checks = [
  [index.includes('id="leadForm"'), 'lead form missing'],
  [index.includes('id="bookingForm"'), 'booking form missing'],
  [index.includes('api.js'), 'API client not loaded by storefront'],
  [admin.includes('api.js') && admin.includes('admin.js'), 'secure admin dependencies missing'],
  [admin.includes('id="loginForm"'), 'admin login form missing'],
  [app.includes('api.createLead(') && app.includes('api.createBooking('), 'server persistence not wired'],
  [app.includes('addLead(') && app.includes('addBooking('), 'offline local fallback missing'],
  [api.includes('/api/admin/login') && api.includes('Bearer'), 'admin API auth client missing'],
  [server.includes('DatabaseSync') && server.includes('scryptSync') && server.includes('timingSafeEqual'), 'database/password security primitives missing'],
  [server.includes('too_many_attempts'), 'login rate limit missing'],
  [app.includes('wa.me/'), 'WhatsApp handoff missing'],
  [gitignore.includes('.env') && gitignore.includes('data/'), 'secret/database ignores missing']
];
for (const [ok, message] of checks) if (!ok) throw new Error(message);

for (const file of ['config.js','storage.js','api.js','app.js','admin.js','server.js','sw.js']) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

const secretPattern = /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,})/;
for (const file of mustExist) {
  const text = fs.readFileSync(file,'utf8');
  if (secretPattern.test(text)) throw new Error(`Possible secret detected in ${file}`);
}

console.log('LocalBizOS V3 smoke tests passed: frontend, API wiring, secure admin, backend primitives, offline fallback, WhatsApp, syntax, and secret hygiene.');
