class RequestError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}
function requireValue(condition, message, status) { if (!condition) throw new RequestError(message, status) }
function string(s, max = 150) { return typeof s === 'string' && s.trim().length > 0 && s.length <= max }
const dateOK = d => typeof d === 'string' && Number.isFinite(Date.parse(d))
const dateOnly = d => dateOK(d) && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d).toISOString().slice(0,10) === d
const positive = n => Number.isSafeInteger(n) && n > 0
const uuid = () => crypto.randomUUID()
const stable = obj => JSON.stringify(obj, function(k,v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])) : v
})
const identical = (a,b) => stable(a) === stable(b)
function json(data,status=200,token=null) {
  const headers = {'Content-Type':'application/json','Cache-Control':'no-store'}
  if (token) headers['Set-Cookie'] = 'trip_guest='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000'
  return new Response(JSON.stringify(data),{status,headers})
}
function publicTrip(row, member) {
  const t = JSON.parse(row.data)
  return {...t,id:row.id, invite:row.invite,revision:row.rev,me:member}
}
function stop(name,mode='') {return {id:uuid(),name,mode,arrival:'',departure:'',duration:'',notes:''}}
function buildTrip(input) {
  const now=Date.now()
  const day=n=>new Date(now + n*86400000).toISOString()
  const member=(name,role,joined)=>({id:uuid(),name,role,joined,left:null})
  if (input.demo) {
    const members=['Aman','Riya','Karan'].map((name,i)=>member(name,i===0?'admin':'member',day(-4)))
    const bill=(title,amount,category,payer,date,fixed)=>({id:uuid(),title,amount,category,payer:members[payer].id,date,fixed,split:'equal',override:false,shares:Object.fromEntries(members.map(m=>[m.id,amount/3]))})
    return { name:'Rajasthan Roadtrip',start:day(-3).slice(0,10),end:day(2).slice(0,10),currency:'INR',closed:false,members,
      stops:[stop('Delhi','train'),stop('Jaipur','cab'),stop('Pushkar','bus'),stop('Udaipur')],
      expenses:[bill('Jaipur hotel booking',900000,'stay',0,day(-3),true),bill('Dinner in Jaipur',240000,'food',1,day(-2),false)] }
  }
  requireValue(string(input.person),'Enter your display name.')
  return {name:input.name,start:input.start,end:input.end,currency:input.currency,closed:false,
    members:[member(input.person.trim(),'admin',day(0))],stops:[stop(input.origin,'cab'),stop(input.destination)],expenses:[]}
}
function uniqueRows(items,label) {
  requireValue(Array.isArray(items),'Invalid '+label+' list.')
  const ids=new Set()
  for(const item of items) {
    requireValue(item && string(item.id,100) && /^[a-zA-Z0-9_-]+$/.test(item.id) && !ids.has(item.id),'Invalid or repeated '+label+' ID.')
    ids.add(item.id)
  }
}
function validate(t) {
  requireValue(string(t.name) && dateOnly(t.start) && dateOnly(t.end) && t.start<=t.end,'Check the trip name and dates.')
  requireValue(typeof t.currency==='string' && /^[A-Z]{3}$/.test(t.currency),'Select a base currency.')
  requireValue(typeof t.closed==='boolean','Invalid trip status.')
  uniqueRows(t.members,'member');uniqueRows(t.stops,'stop');uniqueRows(t.expenses,'expense')
  requireValue(t.stops.length>=2,'Keep an origin and a destination.')
  requireValue(t.members.length>0 && t.members.some(m=>m.role==='admin'&&!m.left),'Keep an active trip admin.')
  const roster=new Map(t.members.map(m=>[m.id,m]))
  for(const m of t.members) requireValue(string(m.name) && ['admin','member'].includes(m.role) && dateOK(m.joined) && (!m.left || (dateOK(m.left) && Date.parse(m.left)>=Date.parse(m.joined))),'Invalid member or departure date.')
  for(const [i,s] of t.stops.entries()) {
    requireValue(string(s.name) && (!s.notes || (typeof s.notes==='string'&&s.notes.length<=4000)), 'Enter a stop name and valid notes.')
    requireValue(i===t.stops.length-1 || ['cab','bus','train','flight','bike','walking'].includes(s.mode),'Choose a travel mode for each leg.')
    requireValue((!s.arrival || dateOK(s.arrival)) && (!s.departure || dateOK(s.departure)) && (!s.arrival || !s.departure || Date.parse(s.arrival)<=Date.parse(s.departure)), 'Check the stop arrival and departure times.')
  }
  let total=0
  for(const e of t.expenses) {
    requireValue(string(e.title) && positive(e.amount) && dateOK(e.date) && roster.has(e.payer),'Check the expense title, amount, date, and payer.')
    requireValue(['stay','food','transport','activities','shopping','other'].includes(String(e.category).toLowerCase()),'Select a valid category.')
    requireValue(['equal','exact'].includes(e.split) && e.shares && typeof e.shares==='object' && !Array.isArray(e.shares),'Select a split method and participants.')
    const shares=Object.entries(e.shares)
    requireValue(shares.length>0,'Select at least one participant.')
    let sum=0
    for(const [id,amt] of shares) {
      const m=roster.get(id)
      requireValue(m && Number.isSafeInteger(amt) && amt>=0,'Invalid expense share.')
      const when=Date.parse(e.date)
      requireValue((Date.parse(m.joined)<=when && (!m.left || when<Date.parse(m.left))) || e.override===true,'Someone was outside the trip on this date. Update the shares or request an admin override.')
      if (e.split==='equal') requireValue(amt===Math.floor(e.amount/shares.length)||amt===Math.ceil(e.amount/shares.length),'Equal shares must differ by at most one minor unit.')
      sum+=amt
    }
    requireValue(sum===e.amount,'The shares must add up to the expense total.')
    total+=e.amount
    requireValue(Number.isSafeInteger(total),'Trip total exceeds the supported amount.')
  }
}
function mutableTrip(body) {
  return Object.fromEntries(['name','start','end','currency','closed','members','stops','expenses'].map(k=>[k,body[k]]))
}
function authorize(old,t,actor) {
  requireValue(!old.closed,'This trip is closed.',409)
  requireValue(!actor.left || Date.parse(actor.left)>Date.now(),'Your membership has ended.',403)
  requireValue(old.members.length===t.members.length,'Use the invite link to add a member.')
  const members=new Map(t.members.map(m=>[m.id,m]))
  for(const m of old.members) {
    const next=members.get(m.id)
    requireValue(next && next.joined===m.joined && next.role===m.role,'Member identity and join time are fixed.')
  }
  requireValue(!old.expenses.length || old.currency===t.currency,'Currency is locked after the first expense.')
  if(actor.role==='admin') return
  requireValue(['name','start','end','currency','closed','members'].every(k=>identical(old[k],t[k])),'Only the admin can manage members, settings and trip closure.',403)
  const oldBills=new Map(old.expenses.map(e=>[e.id,e]))
  requireValue(old.expenses.every(e=>t.expenses.some(current=>current.id===e.id && identical(e,current))),'Only the admin can change previously saved expenses.',403)
  for(const bill of t.expenses) {
    const prev=oldBills.get(bill.id)
    requireValue(!bill.override || identical(prev,bill),'Only an admin can make a date override.',403)
  }
}
function mergeExpenseAddition(input, old) {
  const proposed=mutableTrip(input.trip)
  const base=input.base
  const conflict='Another traveler updated this trip. Refresh and retry your edit.'
  requireValue(base && base.id===input.trip.id && base.revision===input.revision && Array.isArray(base.expenses) && Array.isArray(proposed.expenses),conflict,409)
  for(const key of Object.keys(proposed)) {
    if(key!=='expenses') requireValue(identical(base[key],proposed[key]),conflict,409)
  }
  requireValue(proposed.expenses.length===base.expenses.length+1 && identical(proposed.expenses.slice(0,-1),base.expenses),conflict,409)
  const addition=proposed.expenses.at(-1)
  requireValue(addition && !base.expenses.some(e=>e.id===addition.id),conflict,409)
  const saved=old.expenses.find(e=>e.id===addition.id)
  if(saved) {
    requireValue(identical(saved,addition),conflict,409)
    return old
  }
  return {...old,expenses:[...old.expenses,addition]}
}
const selectRow=(db,column,value)=>db.prepare('SELECT * FROM trip_workspace WHERE '+column+'=?').bind(value).first()
async function update(db,row,trip,acl) {
  const result=await db.prepare('UPDATE trip_workspace SET data=?, acl=?, rev=rev+1 WHERE id=? AND rev=?')
    .bind(JSON.stringify(trip),JSON.stringify(acl),row.id,row.rev).run()
  requireValue(result.meta.changes===1,'Another traveler updated this trip. Refresh and retry your edit.',409)
  return {...row,data:JSON.stringify(trip),rev:row.rev+1}
}
export async function api(request,env) {
 try {
  const url=new URL(request.url)
  const route=url.pathname
  requireValue(request.method==='GET'&&route==='/api/trip' || request.method==='POST'&&['/api/create','/api/save','/api/join'].includes(route),'Endpoint not found.',404)
  const origin=request.headers.get('Origin')
  requireValue(request.method==='GET'||!origin||origin===url.origin,'Invalid request origin.',403)
  const db=env.DB
  await db.prepare('CREATE TABLE IF NOT EXISTS trip_workspace(id TEXT PRIMARY KEY, invite TEXT NOT NULL UNIQUE, rev INTEGER NOT NULL, data TEXT NOT NULL, acl TEXT NOT NULL)').run()
  const existing=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)trip_guest=([a-f0-9-]{36})(?:;|$)/)?.[1]
  const token=existing||uuid()
  const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),n=>n.toString(16).padStart(2,'0')).join('')
  let input={}
  if(request.method==='POST') {
    const raw=await request.text()
    requireValue(raw.length<2000000,'Trip data exceeds the supported size.',413)
    try {input=JSON.parse(raw)} catch {throw new RequestError('Invalid JSON.')}
    requireValue(input && typeof input==='object','Invalid input.')
  }
  if(route==='/api/create') {
    const trip=buildTrip(input);validate(trip)
    const actor=trip.members[0].id
    const row={id:uuid(),invite:uuid(),rev:1,data:JSON.stringify(trip)}
    await db.prepare('INSERT INTO trip_workspace(id,invite,rev,data,acl) VALUES(?,?,?,?,?)').bind(row.id,row.invite,1,row.data,JSON.stringify({[key]:actor})).run()
    return json(publicTrip(row,actor),201,token)
  }
  const join=route==='/api/join'
  const identifier=join?input.invite:route==='/api/trip'?url.searchParams.get('id'):input.trip?.id
  requireValue(string(identifier,150),'Trip identifier missing.')
  const row=await selectRow(db,join?'invite':'id',identifier)
  requireValue(row,'Trip not found.',404)
  const acl=JSON.parse(row.acl)
  const old=JSON.parse(row.data)
  if(join && !acl[key]) {
    requireValue(string(input.person),'Enter your display name.')
    requireValue(!old.closed,'This trip is closed.',409)
    const id=uuid()
    old.members.push({id,name:input.person.trim(),role:'member',joined:new Date().toISOString(),left:null})
    acl[key]=id
    return json(publicTrip(await update(db,row,old,acl),id),200,token)
  }
  const actor=old.members.find(m=>m.id===acl[key])
  requireValue(actor,'Join this trip with its invite link.',403)
  if(route==='/api/save') {
    let currentRow=row
    for(let attempt=0;attempt<3;attempt++) {
      const current=JSON.parse(currentRow.data)
      const currentActor=current.members.find(m=>m.id===actor.id)
      const trip=currentRow.rev===input.revision ? mutableTrip(input.trip) : mergeExpenseAddition(input,current)
      validate(trip)
      authorize(current,trip,currentActor)
      if(trip===current) return json(publicTrip(currentRow,actor.id))
      try {
        const saved=await update(db,currentRow,trip,JSON.parse(currentRow.acl))
        return json(publicTrip(saved,actor.id))
      } catch(err) {
        if(err.status!==409 || !input.base || attempt===2) throw err
        currentRow=await selectRow(db,'id',row.id)
      }
    }
  }
  return json(publicTrip(row,actor.id))
 } catch(err) {
   if(err instanceof RequestError) return json({error:err.message},err.status)
   console.error('Trip request failed',err.message)
   return json({error:'The trip could not be loaded or saved. Please retry.'},500)
 }
}
