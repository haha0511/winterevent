(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const W = canvas.width, H = canvas.height;
  const STORAGE_KEY = 'santaWinterCoins_v1';
  const SLED_KEY = 'santaWinterSled_v1';

  const sleds = [
    { id:'classic', name:'루돌프 레드', color:'#d93445', price:0, desc:'기본 썰매' },
    { id:'ice', name:'아이스 블루', color:'#38a9d6', price:35, desc:'시원한 겨울빛 썰매' },
    { id:'gold', name:'골드 크리스마스', color:'#e8ae32', price:70, desc:'반짝이는 황금 썰매' },
    { id:'forest', name:'포레스트 그린', color:'#269568', price:100, desc:'초록빛 크리스마스 썰매' }
  ];

  let totalCoins = loadNumber(STORAGE_KEY, 0);
  let selectedSled = localStorage.getItem(SLED_KEY) || 'classic';
  if (!sleds.some(s => s.id === selectedSled)) selectedSled = 'classic';

  let state = 'home', player, obstacles, items, particles, snow, score, runCoins;
  let elapsed, obstacleTimer, itemTimer, coinTimer, lastTime, worldSpeed;
  let starShield = false, invincibleUntil = 0, doubleUntil = 0;
  let keys = { left:false, right:false };
  let animationId = 0;

  function loadNumber(key, fallback) {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }
  function saveCoins() {
    localStorage.setItem(STORAGE_KEY, String(totalCoins));
    $('coinTotal').textContent = totalCoins;
    $('shopCoinTotal').textContent = totalCoins;
  }
  function currentSled() { return sleds.find(s => s.id === selectedSled) || sleds[0]; }

  function drawBackground(dt=16) {
    const grad = ctx.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,'#a9e3fb'); grad.addColorStop(1,'#effbff');
    ctx.fillStyle = grad; ctx.fillRect(0,0,W,H);

    // 눈 덮인 산과 숲
    for (let i=0;i<10;i++) {
      const x = i*56-20, y = 85+(i%3)*25;
      ctx.fillStyle = i%2 ? '#8bc0ce' : '#75adbd';
      ctx.beginPath(); ctx.moveTo(x,y+120); ctx.lineTo(x+30,y); ctx.lineTo(x+65,y+120); ctx.fill();
      ctx.fillStyle = '#f5fdff';
      ctx.beginPath(); ctx.moveTo(x+30,y); ctx.lineTo(x+16,y+48); ctx.lineTo(x+46,y+48); ctx.fill();
    }
    // 눈길: 차선과 중앙선 없이 넓고 깨끗하게
    ctx.fillStyle = '#f4fcff';
    ctx.beginPath(); ctx.moveTo(35,0); ctx.lineTo(445,0); ctx.lineTo(510,H); ctx.lineTo(-30,H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c5e5ef'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(35,0); ctx.lineTo(-30,H); ctx.moveTo(445,0); ctx.lineTo(510,H); ctx.stroke();

    ctx.fillStyle = '#fff';
    for (const flake of snow) {
      ctx.globalAlpha = .85;
      ctx.beginPath(); ctx.arc(flake.x,flake.y,flake.r,0,Math.PI*2); ctx.fill();
      flake.y += flake.v * dt / 16;
      flake.x += flake.drift * dt / 16;
      if (flake.y > H+5) { flake.y=-5; flake.x=Math.random()*W; }
      if (flake.x < -5) flake.x=W+5;
      if (flake.x > W+5) flake.x=-5;
    }
    ctx.globalAlpha = 1;
  }

  function drawSanta() {
    const x=player.x, y=player.y, sled=currentSled();
    ctx.save(); ctx.translate(x,y);
    // 썰매 날과 몸체
    ctx.strokeStyle='#8a4829'; ctx.lineWidth=7; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-43,24); ctx.quadraticCurveTo(-50,40,-24,40); ctx.lineTo(40,40); ctx.quadraticCurveTo(57,38,48,25); ctx.stroke();
    ctx.fillStyle=sled.color; ctx.beginPath(); ctx.roundRect(-43,5,86,26,10); ctx.fill();
    ctx.fillStyle='#ffe08a'; ctx.fillRect(-33,8,66,5);
    // 산타 몸과 얼굴
    ctx.fillStyle='#d52d43'; ctx.beginPath(); ctx.roundRect(-22,-30,44,43,13); ctx.fill();
    ctx.fillStyle='#fff'; ctx.fillRect(-22,2,44,8);
    ctx.fillStyle='#ffcfaa'; ctx.beginPath(); ctx.arc(0,-42,17,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,-30,14,0,Math.PI); ctx.fill();
    ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(-6,-44,2,0,Math.PI*2); ctx.arc(6,-44,2,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#d52d43'; ctx.beginPath(); ctx.moveTo(-17,-52); ctx.lineTo(13,-52); ctx.lineTo(5,-76); ctx.closePath(); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(5,-76,5,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.roundRect(-19,-56,38,8,5); ctx.fill();
    ctx.fillStyle='#238b57'; ctx.beginPath(); ctx.ellipse(29,-20,14,19,-.4,0,Math.PI*2); ctx.fill();
    // 보호 효과 표시
    if (starShield || performance.now() < invincibleUntil) {
      ctx.strokeStyle='#ffe56a'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,-15,54,0,Math.PI*2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawObstacle(o) {
    ctx.save(); ctx.translate(o.x,o.y);
    if (o.type==='tree') {
      ctx.fillStyle='#80502d'; ctx.fillRect(-7,10,14,27);
      ctx.fillStyle='#238653';
      for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(0,-35+i*20);ctx.lineTo(-25+i*4,15+i*8);ctx.lineTo(25-i*4,15+i*8);ctx.closePath();ctx.fill();}
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,-30,4,0,Math.PI*2); ctx.fill();
    } else if(o.type==='snowman') {
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,12,20,0,Math.PI*2); ctx.arc(0,-13,14,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#28384a'; ctx.fillRect(-13,-31,26,5); ctx.fillRect(-9,-46,18,16);
      ctx.fillStyle='#e85d35'; ctx.beginPath(); ctx.moveTo(0,-14); ctx.lineTo(20,-10); ctx.lineTo(0,-7); ctx.fill();
      ctx.fillStyle='#243447'; ctx.beginPath(); ctx.arc(-5,-17,2,0,Math.PI*2); ctx.arc(5,-17,2,0,Math.PI*2); ctx.fill();
    } else {
      ctx.fillStyle='#d94a4a'; ctx.beginPath(); ctx.roundRect(-23,-20,46,42,6); ctx.fill();
      ctx.fillStyle='#fff'; ctx.fillRect(-4,-20,8,42); ctx.fillRect(-23,-3,46,8);
      ctx.fillStyle='#f8d66d'; ctx.fillRect(-23,-20,46,5);
    }
    ctx.restore();
  }

  function drawItem(item) {
    ctx.save(); ctx.translate(item.x,item.y);
    ctx.shadowColor='rgba(20,40,60,.25)'; ctx.shadowBlur=9;
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(0,0,item.r+5,0,Math.PI*2); ctx.fill();
    ctx.shadowBlur=0;
    ctx.font=`${item.r*1.55}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(item.emoji,0,1);
    ctx.restore();
  }

  function initGame() {
    player={x:W/2,y:545,r:26};
    obstacles=[]; items=[]; particles=[];
    snow=Array.from({length:65},()=>({x:Math.random()*W,y:Math.random()*H,r:1+Math.random()*2.3,v:.7+Math.random()*1.8,drift:(Math.random()-.5)*.6}));
    score=0; runCoins=0; elapsed=0; obstacleTimer=0; itemTimer=0; coinTimer=0;
    worldSpeed=4.3; starShield=false; invincibleUntil=0; doubleUntil=0;
    updateHud();
  }

  function updateHud() {
    $('score').textContent=Math.floor(score);
    $('runCoins').textContent=runCoins;
    const now=performance.now();
    let labels=[];
    if(starShield) labels.push('⭐ 1회');
    if(now<invincibleUntil) labels.push(`🧦 ${Math.ceil((invincibleUntil-now)/1000)}초`);
    if(now<doubleUntil) labels.push(`🍪 ${Math.ceil((doubleUntil-now)/1000)}초`);
    $('status').textContent=labels.join(' / ') || '없음';
  }

  function spawnObstacle() {
    const x=75+Math.random()*330;
    const types=['tree','snowman','gift'];
    obstacles.push({x,y:-55,type:types[Math.floor(Math.random()*types.length)],r:27});
  }
  function spawnPowerItem() {
    const choices=[
      {type:'star',emoji:'⭐',r:17},
      {type:'sock',emoji:'🧦',r:18},
      {type:'cookie',emoji:'🍪',r:17}
    ];
    const item=choices[Math.floor(Math.random()*choices.length)];
    items.push({...item,x:65+Math.random()*350,y:-35});
  }
  function spawnCoin() {
    items.push({type:'coin',emoji:'🪙',r:13,x:55+Math.random()*370,y:-25});
  }
  function addCoins(amount) {
    runCoins+=amount; totalCoins+=amount; saveCoins();
  }

  function update(dt) {
    const frame=Math.min(dt,34), now=performance.now();
    elapsed+=frame;
    // 난이도에 따라 장애물 생성 간격이 줄고, 화면에 등장하는 장애물 수도 증가
    worldSpeed=Math.min(10.5,4.3+elapsed/42000);
    const difficulty=Math.min(1,elapsed/90000);
    const obstacleInterval= Math.max(390, 1120-difficulty*560);
    obstacleTimer+=frame;
    if(obstacleTimer>=obstacleInterval){spawnObstacle();obstacleTimer=0;}
    // 아이템은 낮은 확률/긴 간격으로 등장
    itemTimer+=frame;
    if(itemTimer>9000+Math.random()*4500){ if(Math.random()<.72) spawnPowerItem(); itemTimer=0; }
    coinTimer+=frame;
    if(coinTimer>1900+Math.random()*1400){ if(Math.random()<.78) spawnCoin(); coinTimer=0; }

    const moveSpeed=0.42*frame;
    if(keys.left) player.x-=moveSpeed;
    if(keys.right) player.x+=moveSpeed;
    player.x=Math.max(40,Math.min(W-40,player.x));

    for(const o of obstacles) o.y+=worldSpeed*frame/16;
    for(const item of items) item.y+=(worldSpeed*.9)*frame/16;
    obstacles=obstacles.filter(o=>o.y<H+65);
    items=items.filter(i=>i.y<H+45);

    const playerRadius=24;
    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i];
      if(Math.hypot(o.x-player.x,o.y-player.y)<o.r+playerRadius-9){
        if(now<invincibleUntil){obstacles.splice(i,1);continue;}
        if(starShield){starShield=false;obstacles.splice(i,1);burst(player.x,player.y,'#ffe56a');}
        else {endGame();return;}
      }
    }
    for(let i=items.length-1;i>=0;i--){
      const it=items[i];
      if(Math.hypot(it.x-player.x,it.y-player.y)<it.r+playerRadius){
        if(it.type==='coin'){addCoins(1);burst(it.x,it.y,'#ffd34e');}
        if(it.type==='star'){starShield=true;burst(it.x,it.y,'#ffe56a');}
        if(it.type==='sock'){invincibleUntil=now+10000;burst(it.x,it.y,'#e6a6ff');}
        if(it.type==='cookie'){doubleUntil=now+10000;burst(it.x,it.y,'#d99a54');}
        items.splice(i,1);
      }
    }
    score+=frame*0.006*(now<doubleUntil?2:1);
    updateHud();
  }

  function burst(x,y,color){
    for(let i=0;i<10;i++) particles.push({x,y,vx:(Math.random()-.5)*4,vy:(Math.random()-.5)*4,life:28,color});
  }
  function drawParticles(dt){
    for(const p of particles){p.x+=p.vx*dt/16;p.y+=p.vy*dt/16;p.life-=dt/16;ctx.globalAlpha=Math.max(0,p.life/28);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1; particles=particles.filter(p=>p.life>0);
  }
  function render(dt=16){
    ctx.clearRect(0,0,W,H);
    drawBackground(dt);
    for(const o of obstacles) drawObstacle(o);
    for(const item of items) drawItem(item);
    drawParticles(dt);
    if(player) drawSanta();
  }

  function loop(time){
    if(state!=='playing') return;
    const dt=time-lastTime; lastTime=time;
    update(dt);
    if(state==='playing'){render(dt);animationId=requestAnimationFrame(loop);}
  }
  function startGame(){
    cancelAnimationFrame(animationId);
    initGame(); state='playing';
    $('homeScreen').classList.add('hidden');
    $('gameOverScreen').classList.add('hidden');
    $('shopScreen').classList.add('hidden');
    lastTime=performance.now(); animationId=requestAnimationFrame(loop);
  }
  function endGame(){
    if(state!=='playing') return;
    state='over'; cancelAnimationFrame(animationId);
    $('finalScore').textContent=Math.floor(score);
    $('finalCoins').textContent=runCoins;
    $('gameOverScreen').classList.remove('hidden');
    render(16);
  }
  function goHome(){
    state='home'; $('gameOverScreen').classList.add('hidden'); $('shopScreen').classList.add('hidden');
    $('homeScreen').classList.remove('hidden'); initGame(); render(16);
  }

  function renderShop(){
    $('shopCoinTotal').textContent=totalCoins;
    const list=$('sledList'); list.innerHTML='';
    for(const sled of sleds){
      const owned=sled.price===0 || localStorage.getItem(`sledOwned_${sled.id}`)==='true';
      const selected=selectedSled===sled.id;
      const row=document.createElement('div'); row.className='sled-option';
      const preview=document.createElement('div'); preview.className='sled-preview';
      preview.innerHTML=`<span style="display:inline-block;width:43px;height:17px;border-radius:9px 9px 5px 5px;background:${sled.color};border-bottom:4px solid #8a4829"></span>`;
      const info=document.createElement('div'); info.className='sled-info';
      const name=document.createElement('b'); name.textContent=sled.name;
      const desc=document.createElement('small'); desc.textContent=sled.desc;
      info.append(name,desc);
      const button=document.createElement('button');
      if(selected){button.textContent='사용 중';button.disabled=true;button.className='owned';}
      else if(owned){button.textContent='선택';button.addEventListener('click',()=>{selectedSled=sled.id;localStorage.setItem(SLED_KEY,selectedSled);renderShop();});}
      else {button.textContent=`🪙 ${sled.price}`;button.addEventListener('click',()=>{
        if(totalCoins<sled.price){button.textContent='코인 부족';return;}
        totalCoins-=sled.price;localStorage.setItem(STORAGE_KEY,String(totalCoins));
        localStorage.setItem(`sledOwned_${sled.id}`,'true'); selectedSled=sled.id;localStorage.setItem(SLED_KEY,selectedSled);
        saveCoins();renderShop();
      });}
      row.append(preview,info,button);list.append(row);
    }
  }
  function openShop(){
    if(state==='playing') return;
    state='shop'; renderShop();
    $('homeScreen').classList.add('hidden'); $('gameOverScreen').classList.add('hidden'); $('shopScreen').classList.remove('hidden');
  }
  function closeShop(){goHome();}

  function setKey(key,down){
    if(key==='ArrowLeft'||key.toLowerCase()==='a') keys.left=down;
    if(key==='ArrowRight'||key.toLowerCase()==='d') keys.right=down;
  }
  document.addEventListener('keydown',e=>{
    if(['ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    setKey(e.key,true);
  });
  document.addEventListener('keyup',e=>setKey(e.key,false));
  window.addEventListener('blur',()=>{keys.left=false;keys.right=false;});

  function bindHold(id,direction){
    const btn=$(id);
    btn.addEventListener('pointerdown',e=>{e.preventDefault(); if(direction<0)keys.left=true;else keys.right=true;});
    ['pointerup','pointerleave','pointercancel'].forEach(type=>btn.addEventListener(type,()=>{if(direction<0)keys.left=false;else keys.right=false;}));
  }
  bindHold('leftButton',-1); bindHold('rightButton',1);

  $('playButton').addEventListener('click',startGame);
  $('retryButton').addEventListener('click',startGame);
  $('homeButton').addEventListener('click',goHome);
  $('shopButton').addEventListener('click',openShop);
  $('closeShopButton').addEventListener('click',closeShop);

  saveCoins();
  initGame();
  render(16);
})();
