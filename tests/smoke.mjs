import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const mustExist = ['index.html','styles.css','config.js','storage.js','app.js','admin.html','admin.js','sw.js','manifest.webmanifest'];
for (const file of mustExist) {
  if (!fs.existsSync(file)) throw new Error(`Missing required file: ${file}`);
}

const index = fs.readFileSync('index.html','utf8');
const admin = fs.readFileSync('admin.html','utf8');
const app = fs.readFileSync('app.js','utf8');
const storage = fs.readFileSync('storage.js','utf8');

const checks = [
  [index.includes('id="leadForm"'), 'lead form missing'],
  [index.includes('id="bookingForm"'), 'booking form missing'],
  [index.includes('storage.js'), 'storage.js not loaded by storefront'],
  [index.includes('admin.html'), 'admin entry link missing'],
  [admin.includes('storage.js') && admin.includes('admin.js'), 'admin dependencies missing'],
  [app.includes('addLead('), 'lead persistence not wired'],
  [app.includes('addBooking('), 'booking persistence not wired'],
  [app.includes('wa.me/'), 'WhatsApp handoff missing'],
  [storage.includes('localbiz-leads-v2') && storage.includes('localbiz-bookings-v2'), 'v2 storage keys missing']
];
for (const [ok, message] of checks) if (!ok) throw new Error(message);

for (const file of ['config.js','storage.js','app.js','admin.js','sw.js']) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

const secretPattern = /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,})/;
for (const file of mustExist) {
  const text = fs.readFileSync(file,'utf8');
  if (secretPattern.test(text)) throw new Error(`Possible secret detected in ${file}`);
}

console.log('LocalBizOS smoke tests passed: required files, JS syntax, lead flow, booking flow, admin wiring, WhatsApp wiring, and basic secret scan.');
