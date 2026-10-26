import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const rootDir = join(scriptDir, '..')
const logoPath = join(rootDir, 'public', 'logo.svg')
const outDir = join(rootDir, 'public', 'icons')

const SIZES = [16, 32, 48, 128]
const SIGNAL = '#e1b73f'
const NAVY = '#102a3b'
const RADIUS_RATIO = 0.22
const LOGO_SIZE_RATIO = 0.68

const logoSvg = await readFile(logoPath, 'utf8')
const pathData = logoSvg.match(/<path d="([^"]+)"/)?.[1]
if (!pathData) {
  throw new Error(`Não foi possível extrair o path do logo em ${logoPath}`)
}

await mkdir(outDir, { recursive: true })

for (const size of SIZES) {
  const radius = Math.round(size * RADIUS_RATIO)
  const logoSize = Math.round(size * LOGO_SIZE_RATIO)
  const logoX = (size - logoSize) / 2
  const logoY = (size - logoSize) / 2

  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="${SIGNAL}"/>
  <g transform="translate(${logoX} ${logoY}) scale(${logoSize / 267} ${logoSize / 259})">
    <path d="${pathData}" fill="${NAVY}"/>
  </g>
</svg>`

  const resvg = new Resvg(iconSvg, {
    fitTo: { mode: 'width', value: size },
  })
  const png = resvg.render().asPng()
  const outFile = join(outDir, `icon-${size}.png`)
  await writeFile(outFile, png)
  console.log(`gerado ${outFile} (${png.length} bytes)`)
}
