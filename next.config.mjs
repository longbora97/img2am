import {PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD} from 'next/constants.js'

export default async function config(phase) {
  if (phase===PHASE_PRODUCTION_BUILD || phase===PHASE_DEVELOPMENT_SERVER) {
    await import('./prepare-codecs.mjs')
  }
  return {devIndicators:false, serverExternalPackages:['heic-decode','png-to-ico','bmp-js']}
}
