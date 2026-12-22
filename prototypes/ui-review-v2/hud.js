const $ = selector => document.querySelector(selector)
const game = $('main'), menu = $('dialog'), stick = $('#stick'), hit = $('#hit')
const mode = () => location.hash === '#mobile' || (!location.hash && matchMedia('(pointer:coarse)').matches)
const clamp = (x,min,max) => Math.max(min,Math.min(max,x))
const start = {x:60,y:49}
let playerX = 44, energy = 78, lastAction = -Infinity, depth = 3.4, lane = -.43
let drag, joystick, movement = 0, resultTimer, flight, feedbackTimer
const keys = new Set()
function position(el,x,y) {
  el.style.left = x+'%'
  el.style.top = y+'%'
}
function renderMode() {
  reset()
  menu.close()
  game.classList.toggle('mobileView',mode())
}
function preview() {
  // Singles sidelines converge towards the far baseline.
  const t = (depth-.5)/6.2
  const x = 50+lane*(23-6.8*t), y = 52-18*t
  position($('#target'),x,y)
  position($('#label'),x,y)
  const hand = playerX > start.x ? 'Trái tay' : 'Phải tay'
  const shot = depth <= 2.5 ? 'Bỏ nhỏ' : hand
  $('#label').textContent = shot+' · '+depth.toFixed(1).replace('.',',')+' m'
  $('#arc').setAttribute('d','M600 275.625 Q'+(start.x+x)*5+' '+(y*5.625-145)+' '+x*10+' '+y*5.625)
}
function clearShot() {
  clearTimeout(resultTimer)
  cancelAnimationFrame(flight)
  game.classList.remove('aiming','result')
  position($('#shuttle'),start.x,start.y)
  $('#shuttle').style.scale = ''
}
function reset() {
  drag = null
  stopStick()
  clearShot()
  keys.clear()
  $('#feedback').textContent = ''
}
function startAim(e) {
  if (drag || menu.open || e.button!==0) return
  const button = e.target.closest('#hit')
  if(!button && (mode() || e.target.closest('button,dialog'))) return
  e.preventDefault()
  const owner = button || game
  owner.setPointerCapture(e.pointerId)
  clearShot()
  $('#feedback').textContent = ''
  drag = {id:e.pointerId,x:e.clientX,y:e.clientY,button}
  game.classList.add('aiming')
  aim(e)
}
function aim(e) {
  if (drag?.id!==e.pointerId) return
  const rect = game.getBoundingClientRect()
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y
  const radius = clamp(rect.height*.16,44,95)
  if(Math.hypot(dx,dy)>6 || drag.moved) {
    drag.moved=true
    lane = clamp(dx/radius,-1,1)
    depth = clamp(3.4-3.3*dy/radius,.5,6.7)
  }
  if(!drag.button && e.clientY-rect.top < rect.height*.56) {
    const t = clamp((52-100*(e.clientY-rect.top)/rect.height)/18,0,1)
    lane = clamp((100*(e.clientX-rect.left)/rect.width-50)/(23-6.8*t),-1,1)
    depth = .5+6.2*t
  }
  depth=Number(depth.toFixed(1))
  position($('#knob'),100*(e.clientX-rect.left)/rect.width,100*(e.clientY-rect.top)/rect.height)
  preview()
}
function release() {
  drag = null
  game.classList.remove('aiming')
  game.classList.add('result')
  const path = $('#arc'), length = path.getTotalLength(), begin = performance.now()
  function tick(now) {
    const t = clamp((now-begin)/600,0,1)
    const point = path.getPointAtLength(length*t)
    position($('#shuttle'),point.x/10,point.y/5.625)
    $('#shuttle').style.scale=1-t*.55
    if(t<1) flight = requestAnimationFrame(tick)
    else resultTimer = setTimeout(clearShot,850)
  }
  flight = requestAnimationFrame(tick)
}
game.addEventListener('pointerdown',startAim)
game.addEventListener('pointermove',aim)
game.addEventListener('pointerup',e=>{
  if(drag?.id===e.pointerId) { aim(e); release() }
})
for(const event of ['pointercancel','lostpointercapture']) game.addEventListener(event,e=>{
  if(drag?.id===e.pointerId) { drag=null; clearShot() }
})
game.addEventListener('contextmenu',e=>e.preventDefault())
hit.addEventListener('click',e=>{
  if(e.detail===0 && !drag) { clearShot(); lane=0; depth=3.4; preview(); release() }
})
function moveStick(e) {
  if(joystick!==e.pointerId) return
  const r=stick.getBoundingClientRect()
  movement=clamp((e.clientX-r.left-r.width/2)/(r.width*.35),-1,1)
  $('#stick i').style.translate=movement*r.width*.29+'px'
}
function stopStick() {
  movement=0
  joystick=null
  $('#stick i').style.translate=''
}
stick.onpointerdown=e=>{
  if(joystick!=null) return
  stick.setPointerCapture(e.pointerId)
  joystick=e.pointerId
  moveStick(e)
}
stick.onpointermove=moveStick
stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=e=>{
  if(e.pointerId===joystick) stopStick()
}
function action(name,cost) {
  if(menu.open) return
  const enough = energy>=cost
  if(enough) {
    energy-=cost
    lastAction=performance.now()
  }
  $('#feedback').textContent=enough?name:'Thiếu thể lực'
  clearTimeout(feedbackTimer)
  feedbackTimer=setTimeout(()=>$('#feedback').textContent='',700)
}
$('#saveBtn').onclick=()=>action('Cứu cầu',35)
$('#jumpBtn').onclick=()=>action('Nhảy',0)
$('#smashBtn').onclick=()=>action('Đập',0)
$('#pause').onclick=()=>{reset(); menu.showModal()}
$('#resume').onclick=()=>menu.close()
menu.querySelectorAll('a').forEach(a=>a.onclick=()=>menu.close())
addEventListener('keydown',e=>{
  if(menu.open || e.repeat) return
  if(e.code==='Escape') { if(drag) reset(); else $('#pause').click(); return }
  if(e.code==='Space' && e.target.closest('button')) return
  keys.add(e.code)
  const actionKey={KeyQ:'#saveBtn',KeyE:'#smashBtn',Space:'#jumpBtn'}[e.code]
  if(actionKey) {e.preventDefault(); $(actionKey).click()}
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',reset)
addEventListener('resize',reset)
addEventListener('hashchange',renderMode)
renderMode()
let prev=performance.now()
function update(time) {
  const dt=clamp((time-prev)/1000,0,.05)
  prev=time
  if(!menu.open) {
    const dx=movement+Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
    if(dx) {
      playerX=clamp(playerX+dt*dx*38,29,70)
      $('#player').style.left=playerX+'%'
      if(drag) preview()
    }
    if(time-lastAction>600) energy=Math.min(78,energy+22*dt)
    const value=Math.round(energy)
    if(value!==Number($('#bar').ariaValueNow)) {
      $('#bar').ariaValueNow=value
      $('#bar div').style.width=value+'%'
      $('.stat b').firstChild.data=value+' '
    }
  }
  requestAnimationFrame(update)
}
requestAnimationFrame(update)
