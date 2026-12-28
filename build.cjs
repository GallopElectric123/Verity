const fs = require('node:fs');
const path = require('node:path');
const { icons } = require('lucide');

const read = file => fs.readFileSync(path.join(__dirname, 'src', file), 'utf8');
const script = ['app.js', 'render.js', 'events.js'].map(read).join('\n');
const lucidePath = path.resolve(path.dirname(require.resolve('lucide')), '../..');
const license = fs.readFileSync(path.join(lucidePath, 'LICENSE'), 'utf8');

// Inline the referenced icons so the demo works without a network connection.
const used = {};
for (const name of new Set(script.match(/[A-Z][A-Za-z0-9]*/g))) {
  if (!icons[name]) continue;
  used[name] = icons[name].map(([tag, attrs]) => {
    const attributes = Object.entries(attrs).map(([k, v]) => k + '="' + v + '"').join(' ');
    return '<' + tag + ' ' + attributes + '/>';
  }).join('');
}

const html = read('shell.html')
  .replace('/*ICONS*/', () => JSON.stringify(used))
  .replace('/*CODE*/', () => script)
  .replace('</body>', () => '\n<!--\n' + license + '\n-->\n</body>');
new Function(script); // Check syntax before replacing the existing demo.
fs.writeFileSync(path.join(__dirname, 'Verity-Demo.html'), html);
console.log('Built Verity-Demo.html');
