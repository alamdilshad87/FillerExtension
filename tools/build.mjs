// node tools/build.mjs  →  dist/bharo/ (load unpacked to try it) and dist/bharo-<version>.zip (upload to the store)
// Only the files listed here go in, and the build stops if your own details are found in any of them.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const files = ['manifest.json', 'background.js', 'icons/logo.svg', ...Object.values(manifest.icons),
  ...['content', 'popup', 'profile', 'ai', 'shared'].flatMap((d) => readdirSync(d).map((f) => `${d}/${f}`))].sort();

const fail = (m) => { console.error(`STOPPED: ${m}`); process.exit(1); };
if (manifest.description.length > 132) fail(`description is ${manifest.description.length} characters, the limit is 132`);
if (manifest.name.length > 75) fail('name is over 75 characters');
for (const f of files) if (!/\.(js|css|html|json|svg|png)$/.test(f) || /my-profile|import\.json/.test(f)) fail(`unexpected file ${f}`);

// Your own details, if you keep them next to the code, must not be in the package.
const mine = new Set();
if (existsSync('my-profile-import.json')) {
  const p = JSON.parse(readFileSync('my-profile-import.json', 'utf8'));
  const a = p.address || {}, h = p.permanent || {}, i = p.india || {};
  for (const v of [...Object.values(p.links || {}), p.personal.email, p.personal.phone, p.personal.dob, p.personal.fatherName, p.personal.motherName,
    [p.personal.firstName, p.personal.lastName].join(' '), a.line1, a.line2, a.pincode, h.line1, h.line2, h.pincode, i.pan,
    ...(p.work || []).map((w) => w.company), ...(p.education || []).map((e) => e.school), ...(p.projects || []).map((x) => x.name)]) if (v && String(v).length > 4 && !manifest.homepage_url.startsWith(v)) // the public repo address is meant to be there
      mine.add(String(v).toLowerCase());
}
const parts = [], central = [];
let offset = 0;
rmSync('dist/bharo', { recursive: true, force: true });
for (const f of files) {
  let data = readFileSync(f);
  if (f === 'shared/starter.js') {
    const line = "STARTER_FILE = 'my-profile-import.json'";
    if (!data.includes(line)) fail('the starter file line in shared/starter.js has changed');
    data = Buffer.from(data.toString().replace(line, "STARTER_FILE = ''"));
  }
  const text = data.toString('latin1').toLowerCase();
  for (const v of mine) if (text.includes(v)) fail(`one of your own details is in ${f}`);
  if (/\.(js|html)$/.test(f) && /\beval\(|new Function\(|<script[^>]+src="https?:/i.test(data.toString())) fail(`remote or generated code in ${f}`);
  mkdirSync(dirname(`dist/bharo/${f}`), { recursive: true });
  writeFileSync(`dist/bharo/${f}`, data);
  const name = Buffer.from(f), z = deflateRawSync(data, { level: 9 });
  const h = Buffer.alloc(26); // fields shared by both zip headers
  h.writeUInt16LE(20, 0); h.writeUInt16LE(8, 4); h.writeUInt16LE(0x21, 8); // fixed date, so the same code gives the same zip
  h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), h, name, z]);
  const end = Buffer.alloc(14);
  end.writeUInt32LE(offset, 10);
  central.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, end, name]));
  parts.push(local);
  offset += local.length;
}
const dir = Buffer.concat(central), eocd = Buffer.alloc(22);
eocd.write('PK\x05\x06', 0, 'latin1');
eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10); eocd.writeUInt32LE(dir.length, 12); eocd.writeUInt32LE(offset, 16);
const zip = `dist/bharo-${manifest.version}.zip`;
writeFileSync(zip, Buffer.concat([...parts, dir, eocd]));
console.log(`${zip}: ${files.length} files, ${Math.round(statSync(zip).size / 1024)} KB. Checked against ${mine.size} of your own details: none inside.`);
