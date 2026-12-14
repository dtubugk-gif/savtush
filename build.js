// Packs the game rules and the content into one file the TV page can load: node build.js
const fs = require('fs'), path = require('path');
const mods = [], seen = new Map();
function add(file) {
  if (seen.has(file)) return seen.get(file);
  const at = mods.length; mods.push(''); seen.set(file, at);
  mods[at] = fs.readFileSync(file, 'utf8').replace(/\r/g, '').replace(/require\('(\.[^']+)'\)/g, (_, r) => `require(${add(path.resolve(path.dirname(file), r) + '.js')})`);
  return at;
}
const main = add(path.join(__dirname, 'lib/table.js'));
fs.writeFileSync(path.join(__dirname, 'docs/room.js'), '/* Made by build.js from lib/ and content/. Change those, not this. */\nwindow.Table = (function () {\nvar defs = [' +
  mods.map(m => 'function (module, require) {\n' + m + '}').join(',\n') + '], got = [];\nfunction need(i) { if (!got[i]) { got[i] = { exports: {} }; defs[i](got[i], need); } return got[i].exports; }\nreturn need(' + main + ').Table;\n})();\n');
console.log('docs/room.js', mods.length, 'files');
