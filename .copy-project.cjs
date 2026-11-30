const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const source = 'C:\\Users\\박권준\\Downloads\\two-beats-main';
const desktop = path.join(os.homedir(), 'Desktop');
const destination = path.join(desktop, '보이스맵');
const excluded = new Set([
  path.join(source, '.copy-project.cjs'),
  path.join(source, '.vscode', 'tasks.json'),
]);

if (!fs.existsSync(source)) throw new Error(`Source project folder not found: ${source}`);
if (!fs.existsSync(desktop)) throw new Error(`Desktop folder not found: ${desktop}`);
if (fs.existsSync(destination)) throw new Error(`Destination already exists: ${destination}`);

fs.cpSync(source, destination, {
  recursive: true,
  filter: (entry) => !excluded.has(path.resolve(entry)),
});

console.log(`Copied project to ${destination}`);
console.log(`Top-level entries: ${fs.readdirSync(destination).length}`);
