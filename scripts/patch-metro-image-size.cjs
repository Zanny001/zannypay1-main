const fs = require('node:fs');
const path = require('node:path');

const metroAssetsPath = path.join(
  process.cwd(),
  'node_modules',
  'metro',
  'src',
  'Assets.js',
);

if (!fs.existsSync(metroAssetsPath)) {
  throw new Error(
    'Metro Assets.js was not found; cannot apply the image-size compatibility patch safely.',
  );
}

let source = fs.readFileSync(metroAssetsPath, 'utf8');
const helper = `
function getImageSizeFromInput(input) {
  // Metro passes both filesystem paths and Node Buffers. image-size v2
  // consumes byte buffers/ArrayBuffers, not Metro's legacy path-string input.
  const bytes = typeof input === 'string' ? fs.readFileSync(input) : input;
  if (ArrayBuffer.isView(bytes)) {
    const { buffer, byteOffset, byteLength } = bytes;
    return getImageSize(buffer.slice(byteOffset, byteOffset + byteLength));
  }
  return getImageSize(bytes);
}
`;

if (!source.includes('function getImageSizeFromInput(input)')) {
  const importLine = "import getImageSize from 'image-size';";
  if (!source.includes(importLine)) {
    throw new Error('Metro image-size import changed; refusing to patch an unknown source layout.');
  }
  source = source.replace(importLine, importLine + helper);
}

source = source.replace(
  'const {width, height} = getImageSize(content);',
  'const {width, height} = getImageSizeFromInput(content);',
);
source = source.replace(
  'const dimensions = isImage ? getImageSize(isImageInput) : null;',
  'const dimensions = isImage ? getImageSizeFromInput(isImageInput) : null;',
);

if (
  source.includes('getImageSize(content)') ||
  source.includes('getImageSize(isImageInput)')
) {
  throw new Error('Metro image-size call sites were not fully patched.');
}

fs.writeFileSync(metroAssetsPath, source);
