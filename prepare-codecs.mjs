import {copyFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
mkdirSync('public/codecs',{recursive:true})
const wasm=require.resolve('@imagemagick/magick-wasm/magick.wasm')
copyFileSync(wasm,'public/codecs/magick.wasm')
copyFileSync(require.resolve('@imagemagick/magick-wasm').replace('index.umd.cjs','index.js'),'public/codecs/magick.js')
copyFileSync(require.resolve('libheif-js/libheif-wasm/libheif-bundle.js'),'public/codecs/heif.js')
copyFileSync('node_modules/@imagemagick/magick-wasm/NOTICE','public/codecs/NOTICE.txt')
copyFileSync('node_modules/libheif-js/LICENSE','public/codecs/LICENSE.txt')
