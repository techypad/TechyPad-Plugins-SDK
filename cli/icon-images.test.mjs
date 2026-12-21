import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { optimizeIcon, previewIcons } from './icon-images.mjs'

test('letterboxes JPEG, PNG and basic SVG on black or transparent keys', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><g><rect width="32" height="16" fill="#fff" /></g></svg>')
  for (const bytes of [svg, await sharp(svg).png().toBuffer(), await sharp(svg).jpeg().toBuffer()]) {
    for (const bg of ['transparent', 'black']) {
      const image = await optimizeIcon(bytes, bg)
      const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      assert.equal(info.width, 256)
      assert.equal(info.height, 256)
      assert.deepEqual([...data.subarray(0, 4)], [0, 0, 0, bg === 'black' ? 255 : 0])
      assert.equal(data[4 * (128 * 256 + 128)], 255)
    }
  }
  const icons = Array(9).fill(await optimizeIcon(svg))
  for (const [target, width] of [['desktop', 504], ['device', 208]]) {
    const meta = await sharp(await previewIcons(icons, target)).metadata()
    assert.equal(meta.width, width)
    assert.equal(meta.height, width)
  }
  await assert.rejects(previewIcons([...icons, icons[0]]))
})

test('rejects active SVG, external resources and unsupported images', async () => {
  for (const body of ['<script/>', '<path onclick="alert"/>', '<image href="file:///a"/>',
    '<g style="fill:red"/>', '<!DOCTYPE svg>', '<path fill="url(#ref)"/>', '&external;'])
    await assert.rejects(optimizeIcon(Buffer.from('<svg>' + body + '</svg>')))
  await assert.rejects(optimizeIcon(Buffer.alloc(4 * 1024 ** 2 + 1)))
  await assert.rejects(optimizeIcon(Buffer.from('text')))
  await assert.rejects(optimizeIcon(Buffer.from('<svg width="9000" height="9000"/>')))
})
