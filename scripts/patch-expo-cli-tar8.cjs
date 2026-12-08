const fs = require('node:fs');
const path = require('node:path');

const cliFile = path.join(
  process.cwd(),
  'node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js'
);

if (!fs.existsSync(cliFile)) {
  throw new Error(\`Expected Expo SDK 54 CLI file was not found: \${cliFile}\`);
}

const source = fs.readFileSync(cliFile, 'utf8');
const marker = 'tarExtract({ input: transformStream';

if (source.includes(marker)) {
  console.log('Expo CLI tar v8 compatibility patch is already applied.');
  process.exit(0);
}

const legacyCall = /await pipeline\\(\\s*stream,\\s*transformStream,\\s*tarExtract\\(\\s*(\\{[\\s\\S]*?\\}),\\s*fileList\\s*\\)\\s*\\);/;

if (!legacyCall.test(source)) {
  throw new Error(
    'Expo CLI tar extraction code did not match the reviewed SDK 54 pattern; refusing an unsafe partial patch.'
  );
}

const patched = source.replace(
  legacyCall,
  (_match, options) =>
    'await Promise.all([\\n' +
    '    pipeline(stream, transformStream),\\n' +
    '    tarExtract({ input: transformStream, ...' + options.slice(1, -1) + ' }, fileList),\\n' +
    '  ]);'
);

fs.writeFileSync(cliFile, patched);
console.log('Applied tar v8 streaming compatibility patch to Expo SDK 54 CLI.');
