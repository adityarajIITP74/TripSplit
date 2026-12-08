function budgetKey(){return ['tripsplit-budget',t.id,t.me,t.currency].join(':')}
function budgetAmount(){return Number(localStorage.getItem(budgetKey())||0)}
function setBudget(){
  const amount=budgetAmount()
  modal('Personal trip budget',input('Spending limit ('+esc(t.currency)+')','limit',amount?amount/unit():'')+'<small>Saved on this device. Enter 0 to clear your limit.</small>',async values=>{
    localStorage.setItem(budgetKey(),String(parseMoney(values.limit)))
    render()
  })
}
function walletPanel(){
  const own=balances().find(m=>m.id===t.me),limit=budgetAmount()
  const status=limit ? money(Math.abs(limit-own.spent))+(limit>=own.spent?' remaining':' over budget') : 'Set a personal spending limit'
  return '<section class="walletpanel"><div><small>Your trip wallet</small><h3>'+money(own.spent)+'</h3><span>Your share across '+t.expenses.filter(e=>Object.hasOwn(e.shares,t.me)).length+' expenses</span></div><div class="budgetbox"><div><b>'+esc(status)+'</b>'+bt(limit?'Edit limit':'Set budget','setBudget()','walletbtn')+'</div>'+(limit?'<progress max="'+limit+'" value="'+Math.min(limit,own.spent)+'"></progress>':'')+'<span>'+(own.net>0?'You get back ':own.net<0?'You owe ':'Balance settled')+(own.net?money(Math.abs(own.net)):'')+'</span></div></section>'
}
let ledgerTerm='',ledgerKind=''
function ledgerResults(){
  const needle=ledgerTerm.trim().toLowerCase()
  const rows=t.expenses.filter(e=>(!ledgerKind||e.category===ledgerKind)&&[e.title,name(e.payer),e.category].join(' ').toLowerCase().includes(needle)).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
  return '<small>'+rows.length+' expenses · '+money(rows.reduce((a,e)=>a+e.amount,0))+'</small>'+(rows.length?exRows(rows):'<p class="empty">No matching expenses.</p>')
}
function ledgerPanel(){
  return '<div class="filterbar"><input aria-label="Search expenses" type="search" placeholder="Search title or payer" value="'+esc(ledgerTerm)+'" oninput="ledgerTerm=this.value;updateLedger()"><select aria-label="Expense category" onchange="ledgerKind=this.value;updateLedger()">'+opts([['','All categories'],...cats.map(c=>[c,cap(c)])],ledgerKind)+'</select></div><div id="ledger-results">'+ledgerResults()+'</div>'
}
function updateLedger(){$('ledger-results').innerHTML=ledgerResults()}
function travelerStatement(id){
  const member=t.members.find(m=>m.id===id)
  const rows=t.expenses.filter(e=>e.payer===id||Object.hasOwn(e.shares,id))
  const b=balances().find(m=>m.id===id)
  modal(member.name+'’s statement','<p>Paid '+money(b.paid)+' · Consumed '+money(b.spent)+'</p><div class="frame"><table><thead><tr><th>Expense</th><th>Paid</th><th>Share</th></tr></thead><tbody>'+rows.map(e=>'<tr><td>'+esc(e.title)+'</td><td>'+money(e.payer===id?e.amount:0)+'</td><td>'+money(e.shares[id]||0)+'</td></tr>').join('')+'</tbody></table></div><p><b>'+(b.net>=0?'Gets back ':'Owes ')+money(Math.abs(b.net))+'</b></p>',async()=>{},'Done')
}
function settlementTools(){
  return '<section class="card wide">'+head('Settlement tools')+'<div class="toolbuttons">'+bt('Copy payment summary','copySettlement()')+bt('Export ledger CSV','exportLedger()')+bt('Print report','window.print()')+'</div><h3>Traveler statements</h3><div class="toolbuttons">'+t.members.map((m,i)=>bt(m.name,'travelerStatement(t.members['+i+'].id)','btn')).join('')+'</div></section>'
}
async function copySettlement(){
  const lines=payments(balances()).map(([from,to,n])=>from+' pays '+to+' '+money(n))
  const summary=[t.name,t.closed?'Final settlement':'Estimated settlement','Trip spend '+money(total()),...(lines.length?lines:['Everyone is settled.'])].join('\n')
  try{await navigator.clipboard.writeText(summary);toast('Payment summary copied')}catch{modal('Payment summary','<textarea readonly>'+esc(summary)+'</textarea>',async()=>{},'Done')}
}
function downloadText(filename,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}))
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function exportLedger(){
  const rows=[['Expense','Date (UTC)','Category','Payer','Participant','Share','Currency','Split','Fixed cost']]
  for(const e of t.expenses)for(const [id,n] of Object.entries(e.shares))rows.push([e.title,e.date,e.category,name(e.payer),name(id),(n/unit()).toFixed(prec()),t.currency,e.split,e.fixed?'Yes':'No'])
  const cell=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"'
  downloadText('trip-ledger.csv','\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
const stopGuides={
  delhi:['India Gate','Old Delhi food walk','Humayun’s Tomb'],
  jaipur:['Hawa Mahal','Amber Fort','Johari Bazaar'],
  ajmer:['Ana Sagar Lake','Ajmer Sharif Dargah','Adhai Din Ka Jhonpra'],
  pushkar:['Pushkar Lake','Brahma Temple','Pushkar market'],
  udaipur:['City Palace','Lake Pichola','Bagore Ki Haveli']
}
function mapSearch(text){return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(text)}
function routeGuide(){
  return '<section class="card wide">'+head('Explore your stops')+'<div class="guidegrid">'+t.stops.map((s,i)=>{
    const ideas=stopGuides[s.name.trim().toLowerCase()]||['Places to visit','Local food','Public transport']
    const next=t.stops[i+1],mode={walking:'walking',cab:'driving',train:'transit',bus:'transit'}[s.mode]
    const directions=next?'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(s.name)+'&destination='+encodeURIComponent(next.name)+(mode?'&travelmode='+mode:''):''
    return '<article><h3>'+esc(s.name)+'</h3>'+ideas.map(p=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(mapSearch(p+' '+s.name))+'">'+esc(p)+'</a>').join('')+(next?'<a class="leglink" target="_blank" rel="noopener noreferrer" href="'+esc(directions)+'">Directions to '+esc(next.name)+'</a>':'')+'</article>'
  }).join('')+'</div></section>'
}
function scenarioLauncher(){
  return '<section class="card wide">'+head('What if we add an expense?',bt('Try a split','openScenario()','btn','wallet'))+'<p class="muted">Preview each traveler’s share and the resulting payments before anyone books.</p></section>'
}
function openScenario(){
  const now=Date.now()
  const eligible=t.members.filter(m=>Date.parse(m.joined)<=now&&(!m.left||Date.parse(m.left)>now))
  if(!eligible.length){toast('No travelers are active today.');return}
  const choices=eligible.map(m=>[m.id,m.name])
  modal('Split simulator',input('Estimated cost ('+esc(t.currency)+')','scenarioAmount','1200')+sel('Who would pay?','scenarioPayer',choices,t.me)+'<fieldset><legend>Who would share it?</legend>'+eligible.map((m,i)=>'<label style="display:inline-flex;gap:5px;align-items:center;margin:5px 10px 5px 0"><input type="checkbox" name="scenarioMember" value="'+i+'" checked> '+esc(m.name)+'</label>').join('')+'</fieldset><div aria-live="polite" id="scenario-result"></div><small>Preview only. Your trip ledger is unchanged.</small>',async()=>{},'Done')
  const update=()=>{
    const target=$('scenario-result')
    try{
      const ids=Array.from(f.querySelectorAll('[name=scenarioMember]:checked'),c=>eligible[Number(c.value)].id).sort()
      const n=parseMoney(f.elements.scenarioAmount.value)
      if(!n||!ids.length)throw Error('Enter a positive cost and choose a traveler.')
      const b=balances(),result=simulateSplit(b,ids,n,f.elements.scenarioPayer.value)
      const pay=payments(result.balances)
      target.innerHTML='<h3>Proposed shares</h3>'+result.shares.map(([id,a])=>'<div class="row"><span>'+esc(name(id))+'</span><b class="push">'+money(a)+'</b></div>').join('')+'<h3>Projected payments</h3>'+(pay.length?pay.map(([from,to,a])=>'<div class="row"><span>'+esc(from)+' pays '+esc(to)+'</span><b class="push">'+money(a)+'</b></div>').join(''):'Everyone is settled.')
    }catch(e){target.textContent=e.message}
  }
  $('fields').oninput=update
  dlg.addEventListener('close',()=>{$('fields').oninput=null},{once:true})
  update()
}
function simulateSplit(balances,ids,amount,payer){
  const shares=ids.map((id,i)=>[id,Math.floor(amount/ids.length)+Number(i<amount%ids.length)])
  const amounts=new Map(shares)
  return {shares,balances:balances.map(b=>({...b,net:b.net+(b.id===payer?amount:0)-(amounts.get(b.id)||0)}))}
}
