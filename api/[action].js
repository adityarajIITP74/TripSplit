const backend = 'https://tripsplit-rajasthan-trail.aloftpassionflower32.chatgpt.site'
export default async function handler(req, res) {
  const url = new URL(req.url,'https://'+req.headers.host)
  const allowed = { '/api/trip':'GET', '/api/join':'POST', '/api/create':'POST', '/api/save':'POST' }
  if (allowed[url.pathname] !== req.method) return res.status(404).end()
  if (req.method==='POST' && req.headers.origin && req.headers.origin !== url.origin) return res.status(403).json({error:'Invalid request origin.'})
  const session=(req.headers.cookie||'').match(/(?:^|;\s*)(trip_guest=[a-f0-9-]{36})(?:;|$)/)?.[1]
  const headers={'Content-Type':'application/json'}
  if(session) headers.Cookie=session
  try {
    const response = await fetch(backend+url.pathname+url.search,{method:req.method,headers,redirect:'error',body:req.method==='GET'?undefined:typeof req.body==='string'?req.body:JSON.stringify(req.body)})
    const cookie=response.headers.getSetCookie().find(value => value.startsWith('trip_guest='))
    if(cookie) res.setHeader('Set-Cookie',cookie)
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    return res.status(response.status).send(await response.text())
  } catch {
    return res.status(502).json({error:'The trip service is unavailable. Please retry.'})
  }
}
