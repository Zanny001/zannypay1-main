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
    'Metro Assets.js was not found; cannot apply the image-size Buffer compatibility patch safely.',
  );
}

let source = fs.readFileSync(metroAssetsPath, 'utf8');
const helper = `
function getImageSizeFromInput(input) {
  // Metro reads image assets as Node Buffers. image-size v2 uses DataView
  // and TextDecoder, both of which need the underlying ArrayBuffer rather
  // than the Buffer/Uint8Array wrapper.
  if (ArrayBuffer.isView(input)) {
    const { buffer, byteOffset, byteLength } = input;
    return getImageSize(buffer.slice(byteOffset, byteOffset + byteLength));
  }
  return getImageSize(input);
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
