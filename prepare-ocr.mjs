import { copyFile, mkdir } from 'node:fs/promises'

const destination = new URL('./public/ocr/', import.meta.url)
await mkdir(destination, { recursive: true })
const files = {
  'tesseract.js/dist': ['tesseract.min.js', 'worker.min.js'],
  'tesseract.js-core': ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  '@tesseract.js-data/eng/4.0.0_best_int': ['eng.traineddata.gz'],
  '@tesseract.js-data/sqi/4.0.0_best_int': ['sqi.traineddata.gz']
}
for (const [directory, names] of Object.entries(files)) {
  for (const name of names) {
    await copyFile(new URL(`./node_modules/${directory}/${name}`, import.meta.url), new URL(name, destination))
  }
}
