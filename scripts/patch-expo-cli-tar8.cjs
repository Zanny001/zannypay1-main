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
const marker = /extract\)?\(\{\s*input:\s*transformStream/;

if (marker.test(source)) {
  console.log('Expo CLI tar v8 compatibility patch is already applied.');
  process.exit(0);
}

const legacyCall =
  /await pipeline\(\s*stream,\s*transformStream,\s*\(0,\s*_tar\(\)\.extract\)\(\s*(\{[\s\S]*?\}),\s*fileList\s*\)\s*\);/;

const match = source.match(legacyCall);
if (!match) {
  const start = source.indexOf('async function extractNpmTarballAsync');
  const excerpt = start < 0 ? 'Extraction function not found' : source.slice(start, start + 1800);
  throw new Error(
    'Expo CLI tar extraction source differs from the expected SDK 54 pattern. No patch was applied.\n' +
      excerpt
  );
}

const options = match[1].trim();
const tarOptions = options
  .slice(1, -1)
  .replace(/\bonentry\s*:/g, 'onEntry:');
const replacement =
  'await Promise.all([\n' +
  '    pipeline(stream, transformStream),\n' +
  '    (0, _tar().extract)({ input: transformStream, ...{' + tarOptions + '} }, fileList),\n' +
  '  ]);';

const patched = source.replace(legacyCall, replacement);
if (!patched.includes('input: transformStream') || !patched.includes('onEntry:')) {
  throw new Error('The tar v8 extraction patch did not produce the required input/onEntry options.');
}

fs.writeFileSync(cliFile, patched);
console.log('Applied tar v8 streaming compatibility patch to Expo SDK 54 CLI.');
