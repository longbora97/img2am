import { NextResponse } from 'next/server'
import { randomUUID, createHash } from 'node:crypto'
import { configured, recordVisit, recordConversion } from '../../stats'

export async function POST(request) {
  if (!configured()) return new Response(null,{status:204})
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return new Response(null,{status:403})
  }
  if(request.headers.get('x-local-conversion')==='1'){
    if(request.headers.get('sec-fetch-site')!=='same-origin')return new Response(null,{status:403})
    await recordConversion()
    return new Response(null,{status:204})
  }
  const cookie = request.cookies.get('img2am_visitor')?.value
  const id = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(cookie) ? cookie : randomUUID()
  try {
    const stats = await recordVisit(createHash('sha256').update(id).digest('hex'))
    const response = NextResponse.json(stats,{headers:{'Cache-Control':'no-store'}})
    if (id !== cookie) response.cookies.set('img2am_visitor',id,{
      httpOnly:true, sameSite:'lax', path:'/', maxAge:31536000,
      secure:request.nextUrl.protocol==='https:'
    })
    return response
  } catch {
    console.warn('Visitor statistics unavailable. Check MongoDB configuration and permissions.')
    return new Response(null,{status:503})
  }
}
