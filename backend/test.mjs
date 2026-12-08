import test from 'node:test'
import assert from 'node:assert/strict'
import { createDB } from './local-db.mjs'
import { api } from './backend.mjs'

test('two travelers edit a private trip, split money and close it', async () => {
  const env={DB:createDB()}
  async function call(path, body, cookie='') {
    const request=new Request('https://test.example/api/'+path,{
      method: body ? 'POST':'GET',headers:{Cookie:cookie},body:body?JSON.stringify(body):undefined
    })
    const response=await api(request,env)
    return {status:response.status, data:await response.json(), cookie:response.headers.get('Set-Cookie')?.split(';')[0]}
  }
  const create=await call('create',{demo:true})
  assert.equal(create.status,201)
  const admin=create.cookie
  let trip=create.data
  const save=(t,cookie=admin)=>call('save',{trip:t,revision:t.revision},cookie)
  const read=cookie=>call('trip?id='+trip.id,null,cookie)
  assert.equal((await read('')).status,403)
  const join=await call('join',{invite:trip.invite,person:'Neha'})
  const neha=join.data.me
  assert.equal(join.data.members.length,4)
  assert.equal((await call('join',{invite:trip.invite,person:'Neha'},join.cookie)).data.members.length,4)
  assert.equal((await save(trip)).status,409)
  trip=(await read(admin)).data
  const conflict=structuredClone(trip)
  trip.stops.splice(2,0,{id:'ajmer',name:'Ajmer',mode:'bus'})
  trip=(await save(trip)).data
  assert.equal((await read(join.cookie)).data.stops[2].name,'Ajmer')
  assert.equal((await save(conflict)).status,409)
  assert.equal((await save({...trip,closed:true},join.cookie)).status,403)
  const expense={id:'rental',title:'Scooter rental',amount:120000,category:'transport',date:new Date().toISOString(),payer:trip.members[2].id,shares:Object.fromEntries(trip.members.map(m=>[m.id,30000])),fixed:false,split:'equal',override:false}
  trip.expenses.push(expense)
  const invalid=structuredClone(trip)
  invalid.expenses.at(-1).date=trip.expenses[0].date
  assert.equal((await save(invalid)).status,400)
  invalid.expenses.at(-1).override=true
  assert.equal((await save(invalid,join.cookie)).status,403)
  const bad=structuredClone(trip)
  bad.expenses.at(-1).shares[neha]++
  assert.equal((await save(bad)).status,400)
  trip=(await save(trip)).data
  const totals=trip.members.map(m=>trip.expenses.reduce((net,e)=>net+(e.payer===m.id?e.amount:0)-(e.shares[m.id]??0),0))
  assert.deepEqual(totals,[490000,-170000,-290000,-30000])
  const pastDate=structuredClone(trip)
  pastDate.members[3].left=trip.members[3].joined
  assert.equal((await save(pastDate)).status,400)
  trip.closed=true
  trip=(await save(trip)).data
  assert.equal(trip.closed,true)
  assert.equal((await save(trip)).status,409)
  assert.equal((await call('join',{invite:trip.invite,person:'Late'})).status,409)
  env.DB.close()
})

test('simultaneous new expense entries survive and a repeated submission is idempotent', async () => {
  const env={DB:createDB()}
  async function post(path,data,cookie='') {
    return api(new Request('https://test.example/api/'+path,{method:'POST',headers:{Cookie:cookie},body:JSON.stringify(data)}),env)
  }
  const created=await post('create',{demo:true})
  const cookie=created.headers.get('set-cookie').split(';')[0]
  const base=await created.json()
  const proposal=id=>({...base,expenses:[...base.expenses,{...base.expenses[0],id,title:id}]})
  const save=id=>post('save',{base,trip:proposal(id),revision:base.revision},cookie)
  const responses=await Promise.all([save('taxi'),save('breakfast')])
  assert.deepEqual(responses.map(r=>r.status),[200,200])
  const repeated=await save('taxi')
  assert.equal(repeated.status,200)
  const trip=await repeated.json()
  assert.equal(trip.expenses.length,4)
  assert.deepEqual(trip.expenses.slice(2).map(e=>e.id).sort(),['breakfast','taxi'])
  env.DB.close()
})
