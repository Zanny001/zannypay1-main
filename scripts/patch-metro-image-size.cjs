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
  const anchor = 'function getAssetSize(';
  if (!source.includes(anchor)) {
    throw new Error('Metro asset-size function changed; refusing to patch an unknown source layout.');
  }
  source = source.replace(anchor, helper + '\n' + anchor);
}

const bufferCall = 'getImageSize(content)';
const pathCall = 'getImageSize(isImageInput)';
if (source.includes(bufferCall)) {
  source = source.replace(bufferCall, 'getImageSizeFromInput(content)');
}
if (source.includes(pathCall)) {
  source = source.replace(pathCall, 'getImageSizeFromInput(isImageInput)');
}

if (source.includes(bufferCall) || source.includes(pathCall)) {
  throw new Error('Metro image-size call sites were not fully patched.');
}

fs.writeFileSync(metroAssetsPath, source);
