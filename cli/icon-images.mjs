import sharp from 'sharp'

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex')
const limits = { limitInputPixels: 4096 ** 2, failOn: 'warning' }

// Only simple vector geometry. Never pass styles, references, entities or external resources to the renderer.
function checkSvg(bytes) {
  const svg = bytes.toString('utf8').trim()
  if (bytes.length > 256 * 1024 || !svg.startsWith('<svg') || /[^\x09\x0a\x0d\x20-\x7e]/.test(svg))
    throw new Error('Expected PNG, JPEG or simple SVG')
  const tag = /<\/?(svg|g|path|rect|circle|ellipse|polygon|polyline|line)\b/y
  const attr = /\s+([\w-]+)\s*=\s*(["'])([a-zA-Z0-9#.,+%\s:/-]+)\2/y
  const stack = []
  let pos = 0
  while (pos < svg.length) {
    tag.lastIndex = pos
    const match = tag.exec(svg)
    if (!match || stack.length > 24) throw new Error('Unsupported SVG element')
    const name = match[1]
    pos = tag.lastIndex
    if (match[0].startsWith('</')) {
      if (stack.pop() !== name || svg[pos++] !== '>') throw new Error('Invalid SVG closing tag')
    } else {
      if ((name === 'svg') !== !stack.length) throw new Error('Invalid SVG root')
      attr.lastIndex = pos
      for (let a; (a = attr.exec(svg));) {
        if (a[1] === 'xmlns' ? a[3] !== 'http://www.w3.org/2000/svg' :
          !/^(viewBox|width|height|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|d|points|fill|fill-rule|stroke|stroke-width|stroke-linejoin|stroke-linecap|opacity|color)$/.test(a[1]))
          throw new Error('Unsupported SVG attribute')
        pos = attr.lastIndex
      }
      while (/\s/.test(svg[pos])) pos++
      if (svg[pos] === '/') pos++
      else stack.push(name)
      if (svg[pos++] !== '>') throw new Error('Unsafe or invalid SVG')
    }
    while (/\s/.test(svg[pos])) pos++
    if (!stack.length && pos !== svg.length) throw new Error('Multiple SVG roots')
  }
  if (stack.length) throw new Error('Unclosed SVG element')
}

export async function optimizeIcon(bytes, background = 'black') {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 4 * 1024 ** 2)
    throw new Error('Expected an icon up to 4 MiB')
  if (!['black', 'transparent'].includes(background)) throw new Error('Invalid icon background')
  if (!bytes.subarray(0, 8).equals(pngSignature) &&
      !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)) checkSvg(bytes)
  const pipeline = sharp(bytes, limits).rotate().resize(256, 256, { fit: 'contain', background })
  if (background === 'black') pipeline.flatten({ background })
  return pipeline.png().toBuffer()
}

export async function previewIcons(pngBuffers, target = 'desktop') {
  if (!['desktop', 'device'].includes(target) || !pngBuffers.length || pngBuffers.length > 9)
    throw new Error('Expected desktop or device and 1-9 icons')
  const size = target === 'device' ? 64 : 152
  const gap = target === 'device' ? 4 : 12
  const pitch = size + gap
  const tiles = []
  for (const [i, png] of pngBuffers.entries()) {
    if (!Buffer.isBuffer(png) || !png.subarray(0, 8).equals(pngSignature))
      throw new Error('Preview expects optimized PNG icons')
    const input = await sharp(png, limits).resize(size, size).png().toBuffer()
    tiles.push({ input, left: gap + i % 3 * pitch, top: gap + Math.floor(i / 3) * pitch })
  }
  return sharp({ create: { width: 3 * pitch + gap, height: Math.ceil(tiles.length / 3) * pitch + gap,
    channels: 3, background: target === 'device' ? '#000' : '#1c1f24' } }).composite(tiles).png().toBuffer()
}
