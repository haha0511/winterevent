(() => {
  const canvas=document.getElementById('gameCanvas'),ctx=canvas.getContext('2d');
  const $=id=>document.getElementById(id),W=canvas.width,H=canvas.height;
  const STORAGE_KEY='santaWinterCoins_v1',SLED_KEY='santaWinterSled_v1';
  const sleds=[
    {id:'classic',name:'루돌프 레드',color:'#d93445',price:0,desc:'기본 썰매'},
    {id:'ice',name:'아이스 블루',color:'#38a9d6',price:35,desc:'시원한 겨울빛 썰매'},
    {id:'gold',name:'골드 크리스마스',color:'#e8ae32',price:70,desc:'반짝이는 황금 썰매'},
    {id:'forest',name:'포레스트 그린',color:'#269568',price:100,desc:'초록빛 크리스마스 썰매'}
  ];
  let totalCoins=Math.max(0,Number(localStorage.getItem(STORAGE_KEY))||0);
  let selectedSled=localStorage.getItem(SLED_KEY)||'classic';
  if(!sleds.some(s=>s.id===selectedSled))selectedSled='classic';
  let state='home',player,obstacles,items,particles,snow,score,runCoins,elapsed,obstacleTimer,itemTimer,coinTimer,lastTime,worldSpeed;
  let starShield=false,invincibleUntil=0,doubleUntil=0,keys={left:false,right:false},animationId=0;
  let lastSockPickup=-Infinity;

  function saveCoins(){localStorage.setItem(STORAGE_KEY,String(totalCoins));$('coinTotal').textContent=totalCoins;$('shopCoinTotal').textContent=totalCoins;}
  function currentSled(){return sleds.find(s=>s.id===selectedSled)||sleds[0];}
  function roadEdges(y){
    const t=Math.max(0,Math.min(1,y/H));
    const curve=Math.sin((y/150)+elapsed/9000)*7*t;
    return {left:W/2-28-225*t+curve,right:W/2+28+225*t+curve,t};
  }
  function drawBackground(dt=16){
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#8bcce9');g.addColorStop(.48,'#d8f2fb');g.addColorStop(1,'#f7fcff');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);

    // Distant mountain silhouettes establish a clear horizon.
    ctx.fillStyle='#7eafc2';
    ctx.beginPath();ctx.moveTo(0,190);ctx.lineTo(55,95);ctx.lineTo(105,165);ctx.lineTo(165,75);ctx.lineTo(235,185);ctx.lineTo(310,90);ctx.lineTo(380,175);ctx.lineTo(430,105);ctx.lineTo(480,180);ctx.lineTo(480,330);ctx.lineTo(0,330);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f4fcff';
    for(const [x,y,w] of [[55,95,26],[165,75,34],[310,90,30],[430,105,24]]){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-w/2,y+52);ctx.lineTo(x,y+40);ctx.lineTo(x+w/2,y+52);ctx.closePath();ctx.fill();
    }

    // Snowfield beyond the winding track.
    ctx.fillStyle='#e8f7fc';ctx.fillRect(0,180,W,H-180);
    const top=190,bottom=H+30,topL=roadEdges(top),bottomL=roadEdges(bottom);
    ctx.fillStyle='#b8dce8';
    ctx.beginPath();ctx.moveTo(topL.left,top);ctx.lineTo(topL.right,top);ctx.lineTo(bottomL.right,bottom);ctx.lineTo(bottomL.left,bottom);ctx.closePath();ctx.fill();

    // Main track: subtle blue-white packed snow, tapered toward the horizon.
    ctx.fillStyle='#f9fdff';
    ctx.beginPath();ctx.moveTo(topL.left+5,top);ctx.lineTo(topL.right-5,top);ctx.lineTo(bottomL.right-8,bottom);ctx.lineTo(bottomL.left+8,bottom);ctx.closePath();ctx.fill();

    // Track edge ribbons, tapering with distance.
    for(const side of [-1,1]){
      ctx.beginPath();
      for(let y=top;y<=bottom;y+=8){const e=roadEdges(y),x=side<0?e.left:e.right;if(y===top)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
      ctx.strokeStyle='#a6d5e5';ctx.lineWidth=2;ctx.stroke();
    }

    // Perspective snow grooves and occasional tiny reflective flecks.
    const phase=(elapsed*worldSpeed*.045)%72;
    for(let i=0;i<12;i++){
      const y=top+((i*72+phase)%(H-top));
      const e=roadEdges(y),t=e.t;
      ctx.strokeStyle=`rgba(128,181,199,${.08+.16*t})`;ctx.lineWidth=.6+2*t;
      ctx.beginPath();ctx.moveTo(W/2-2,y);ctx.lineTo(W/2+2,y+3+12*t);ctx.stroke();
    }

    // Snowy fir trees and red/white trail posts scale with depth.
    for(let i=0;i<13;i++){
      const y=205+((i*63+(elapsed*worldSpeed*.10)%819)%819);
      const e=roadEdges(y),t=e.t,scale=.22+.92*t;
      for(const side of [-1,1]){
        const x=(side<0?e.left-22*scale:e.right+22*scale);
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
        ctx.fillStyle='#795334';ctx.fillRect(-4,10,8,19);
        ctx.fillStyle='#246f58';
        for(let k=0;k<3;k++){ctx.beginPath();ctx.moveTo(0,-28+k*15);ctx.lineTo(-17+k*3,15+k*9);ctx.lineTo(17-k*3,15+k*9);ctx.closePath();ctx.fill();}
        ctx.fillStyle='#f7fdff';ctx.beginPath();ctx.moveTo(0,-28);ctx.lineTo(-7,-10);ctx.lineTo(7,-10);ctx.closePath();ctx.fill();
        ctx.restore();
        if(i%2===0){
          ctx.save();ctx.translate(side<0?e.left-8*scale:e.right+8*scale,y+25*scale);ctx.scale(scale,scale);
          ctx.fillStyle='#d94b54';ctx.fillRect(-3,-11,6,22);ctx.fillStyle='#fff';ctx.fillRect(-3,-4,6,5);ctx.restore();
        }
      }
    }

    // Foreground snowflakes create motion while the horizon stays stable.
    ctx.fillStyle='#fff';
    for(const f of snow){
      ctx.globalAlpha=.45+.45*(f.r/3);ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();
      f.y+=f.v*dt/16;f.x+=f.drift*dt/16;
      if(f.y>H+5){f.y=-5;f.x=Math.random()*W;}
      if(f.x< -5)f.x=W+5;if(f.x>W+5)f.x=-5;
    }
    ctx.globalAlpha=1;
  }
  function drawSanta(){
    const x=player.x,y=player.y,sled=currentSled();ctx.save();ctx.translate(x,y);
    ctx.strokeStyle='#8a4829';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-43,24);ctx.quadraticCurveTo(-50,40,-24,40);ctx.lineTo(40,40);ctx.quadraticCurveTo(57,38,48,25);ctx.stroke();
    ctx.fillStyle=sled.color;ctx.beginPath();ctx.roundRect(-43,5,86,26,10);ctx.fill();ctx.fillStyle='#ffe08a';ctx.fillRect(-33,8,66,5);
    ctx.fillStyle='#d52d43';ctx.beginPath();ctx.roundRect(-22,-30,44,43,13);ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(-22,2,44,8);
    ctx.fillStyle='#ffcfaa';ctx.beginPath();ctx.arc(0,-42,17,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-30,14,0,Math.PI);ctx.fill();
    ctx.fillStyle='#222';ctx.beginPath();ctx.arc(-6,-44,2,0,Math.PI*2);ctx.arc(6,-44,2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d52d43';ctx.beginPath();ctx.moveTo(-17,-52);ctx.lineTo(13,-52);ctx.lineTo(5,-76);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(5,-76,5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.roundRect(-19,-56,38,8,5);ctx.fill();
    ctx.fillStyle='#238b57';ctx.beginPath();ctx.ellipse(29,-20,14,19,-.4,0,Math.PI*2);ctx.fill();
    if(starShield||performance.now()<invincibleUntil){ctx.strokeStyle='#ffe56a';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,-15,54,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  function drawObstacle(o){
    const t=Math.max(.08,Math.min(1,(o.y-190)/(H-190))),scale=.28+.92*t;
    ctx.save();ctx.translate(o.x,o.y);ctx.scale(scale,scale);
    if(o.type==='tree'){
      ctx.fillStyle='#80502d';ctx.fillRect(-7,10,14,27);ctx.fillStyle='#238653';
      for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(0,-35+i*20);ctx.lineTo(-25+i*4,15+i*8);ctx.lineTo(25-i*4,15+i*8);ctx.closePath();ctx.fill();}
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-30,4,0,Math.PI*2);ctx.fill();
    }else if(o.type==='snowman'){
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,12,20,0,Math.PI*2);ctx.arc(0,-13,14,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#28384a';ctx.fillRect(-13,-31,26,5);ctx.fillRect(-9,-46,18,16);
      ctx.fillStyle='#e85d35';ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(20,-10);ctx.lineTo(0,-7);ctx.fill();
      ctx.fillStyle='#243447';ctx.beginPath();ctx.arc(-5,-17,2,0,Math.PI*2);ctx.arc(5,-17,2,0,Math.PI*2);ctx.fill();
    }else{
      ctx.fillStyle='#d94a4a';ctx.beginPath();ctx.roundRect(-23,-20,46,42,6);ctx.fill();
      ctx.fillStyle='#fff';ctx.fillRect(-4,-20,8,42);ctx.fillRect(-23,-3,46,8);
      ctx.fillStyle='#f8d66d';ctx.fillRect(-23,-20,46,5);
    }
    ctx.restore();
  }
  function drawItem(it){
    const t=Math.max(.08,Math.min(1,(it.y-190)/(H-190))),scale=.32+.95*t;
    ctx.save();ctx.translate(it.x,it.y);ctx.scale(scale,scale);
    ctx.shadowColor='#31556a88';ctx.shadowBlur=12;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,it.r+7,0,Math.PI*2);ctx.fill();
    ctx.shadowBlur=0;ctx.strokeStyle=it.type==='coin'?'#e5ad36':'#9bc8d8';ctx.lineWidth=2;ctx.stroke();
    ctx.font=`${it.r*1.65}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.emoji,0,1);
    ctx.restore();
  }
  function initGame(){
    player={x:W/2,y:545,vx:0,r:26};obstacles=[];items=[];particles=[];
    snow=Array.from({length:65},()=>({x:Math.random()*W,y:Math.random()*H,r:1+Math.random()*2.3,v:.7+Math.random()*1.8,drift:(Math.random()-.5)*.6}));
    score=0;runCoins=0;elapsed=0;obstacleTimer=0;itemTimer=0;coinTimer=0;worldSpeed=4.3;
    starShield=false;invincibleUntil=0;doubleUntil=0;lastSockPickup=-Infinity;updateHud();
  }
  function updateHud(){
    $('score').textContent=Math.floor(score);$('runCoins').textContent=runCoins;
    const now=performance.now(),labels=[];
    if(starShield)labels.push('⭐ 1회');
    if(now<invincibleUntil)labels.push(`🧦 ${Math.ceil((invincibleUntil-now)/1000)}초`);
    if(now<doubleUntil)labels.push(`🍪 ${Math.ceil((doubleUntil-now)/1000)}초`);
    $('status').textContent=labels.join(' / ')||'없음';
  }
  function spawnObstacle(){const y=195,x= W/2+(Math.random()-.5)*42,types=['tree','snowman','gift'];obstacles.push({x,y,laneOffset:(Math.random()-.5)*330,type:types[Math.floor(Math.random()*types.length)],r:10,depth:0});}
  function spawnPowerItem(){
    const now=performance.now(),choices=[{type:'star',emoji:'⭐',r:17},{type:'sock',emoji:'🧦',r:18},{type:'cookie',emoji:'🍪',r:17}];
    if(now<invincibleUntil)return;
    const c=choices[Math.floor(Math.random()*choices.length)];items.push({...c,x:W/2,y:195,laneOffset:(Math.random()-.5)*270,depth:0});
  }
  function spawnCoin(){items.push({type:'coin',emoji:'🪙',r:8,x:W/2,y:195,laneOffset:(Math.random()-.5)*300,depth:0});}
  function addCoins(n){runCoins+=n;totalCoins+=n;saveCoins();}
  function burst(x,y,color){for(let i=0;i<10;i++)particles.push({x,y,vx:(Math.random()-.5)*4,vy:(Math.random()-.5)*4,life:28,color});}
  function update(dt){
    const frame=Math.min(dt,34),now=performance.now();elapsed+=frame;
    // 속도는 시간이 지날수록 계속 증가하며 최고 속도 제한을 둔다.
    worldSpeed=Math.min(13,4.2+elapsed/18000);
    // 속도가 증가할수록 장애물도 더 자주 생성된다.
    const difficulty=Math.min(1,elapsed/75000);
    const obstacleInterval=Math.max(300,1050-difficulty*690);
    obstacleTimer+=frame;if(obstacleTimer>=obstacleInterval){spawnObstacle();obstacleTimer=0;}
    itemTimer+=frame;if(itemTimer>8500+Math.random()*4500){if(Math.random()<.68)spawnPowerItem();itemTimer=0;}
    coinTimer+=frame;if(coinTimer>1700+Math.random()*1300){if(Math.random()<.78)spawnCoin();coinTimer=0;}

    // 즉시 방향 전환하지 않고 가속도와 관성으로 미끄러지듯 이동한다.
    const acceleration=0.00165*frame;
    if(keys.left)player.vx-=acceleration;
    if(keys.right)player.vx+=acceleration;
    if(!keys.left&&!keys.right)player.vx*=Math.pow(0.985,frame/16);
    player.vx=Math.max(-0.62,Math.min(0.62,player.vx));
    player.x+=player.vx*frame;
    if(player.x<39){player.x=39;player.vx=Math.max(0,player.vx)*0.25;}
    if(player.x>W-39){player.x=W-39;player.vx=Math.min(0,player.vx)*0.25;}

    const advance=worldSpeed*frame/16;
    for(const o of obstacles){
      o.y+=advance;
      const t=Math.max(0,Math.min(1,(o.y-190)/(H-190)));
      const laneOffset=o.laneOffset??(o.x-W/2);
      o.x=W/2+laneOffset*(.12+.88*t)+Math.sin(elapsed/1600+laneOffset)*2*t;
      o.r=10+17*t;
    }
    for(const it of items){
      it.y+=advance*.92;
      const t=Math.max(0,Math.min(1,(it.y-190)/(H-190)));
      const laneOffset=it.laneOffset??(it.x-W/2);
      it.x=W/2+laneOffset*(.12+.88*t);
      it.r=8+9*t;
    }
    obstacles=obstacles.filter(o=>o.y<H+70);items=items.filter(i=>i.y<H+50);

    for(let i=obstacles.length-1;i>=0;i--){
      const o=obstacles[i];
      if(Math.hypot(o.x-player.x,o.y-player.y)<(10+17*Math.max(0,Math.min(1,(o.y-190)/(H-190))))+player.r-9){
        if(now<invincibleUntil){obstacles.splice(i,1);continue;}
        if(starShield){starShield=false;obstacles.splice(i,1);burst(player.x,player.y,'#ffe56a');}
        else{endGame();return;}
      }
    }
    for(let i=items.length-1;i>=0;i--){
      const it=items[i];
      if(Math.hypot(it.x-player.x,it.y-player.y)<(8+9*Math.max(0,Math.min(1,(it.y-190)/(H-190))))+player.r){
        if(it.type==='coin'){addCoins(1);burst(it.x,it.y,'#ffd34e');}
        else if(it.type==='star'){starShield=true;burst(it.x,it.y,'#ffe56a');}
        else if(it.type==='sock'){
          // 이미 양말 무적 상태라면 효과는 중첩되지 않는다.
          if(now>=invincibleUntil){invincibleUntil=now+5000;lastSockPickup=now;burst(it.x,it.y,'#e6a6ff');}
        }else if(it.type==='cookie'){doubleUntil=now+10000;burst(it.x,it.y,'#d99a54');}
        items.splice(i,1);
      }
    }
    score+=frame*.006*(now<doubleUntil?2:1);updateHud();
  }
  function drawParticles(dt){for(const p of particles){p.x+=p.vx*dt/16;p.y+=p.vy*dt/16;p.life-=dt/16;ctx.globalAlpha=Math.max(0,p.life/28);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;particles=particles.filter(p=>p.life>0);}
  function render(dt=16){ctx.clearRect(0,0,W,H);drawBackground(dt);for(const o of obstacles)drawObstacle(o);for(const it of items)drawItem(it);drawParticles(dt);if(player)drawSanta();}
  function loop(time){if(state!=='playing')return;const dt=time-lastTime;lastTime=time;update(dt);if(state==='playing'){render(dt);animationId=requestAnimationFrame(loop);}}
  function startGame(){cancelAnimationFrame(animationId);initGame();state='playing';$('homeScreen').classList.add('hidden');$('gameOverScreen').classList.add('hidden');$('shopScreen').classList.add('hidden');lastTime=performance.now();animationId=requestAnimationFrame(loop);}
  function endGame(){if(state!=='playing')return;state='over';cancelAnimationFrame(animationId);$('finalScore').textContent=Math.floor(score);$('finalCoins').textContent=runCoins;$('gameOverScreen').classList.remove('hidden');render(16);}
  function goHome(){state='home';$('gameOverScreen').classList.add('hidden');$('shopScreen').classList.add('hidden');$('homeScreen').classList.remove('hidden');initGame();render(16);}
  function renderShop(){
    $('shopCoinTotal').textContent=totalCoins;const list=$('sledList');list.innerHTML='';
    for(const sled of sleds){
      const owned=sled.price===0||localStorage.getItem(`sledOwned_${sled.id}`)==='true',selected=selectedSled===sled.id;
      const row=document.createElement('div');row.className='sled-option';
      const preview=document.createElement('div');preview.className='sled-preview';preview.innerHTML=`<span style="display:inline-block;width:43px;height:17px;border-radius:9px 9px 5px 5px;background:${sled.color};border-bottom:4px solid #8a4829"></span>`;
      const info=document.createElement('div');info.className='sled-info';const name=document.createElement('b');name.textContent=sled.name;const desc=document.createElement('small');desc.textContent=sled.desc;info.append(name,desc);
      const button=document.createElement('button');
      if(selected){button.textContent='사용 중';button.disabled=true;button.className='owned';}
      else if(owned){button.textContent='선택';button.addEventListener('click',()=>{selectedSled=sled.id;localStorage.setItem(SLED_KEY,selectedSled);renderShop();});}
      else{button.textContent=`🪙 ${sled.price}`;button.addEventListener('click',()=>{if(totalCoins<sled.price){button.textContent='코인 부족';return;}totalCoins-=sled.price;localStorage.setItem(STORAGE_KEY,String(totalCoins));localStorage.setItem(`sledOwned_${sled.id}`,'true');selectedSled=sled.id;localStorage.setItem(SLED_KEY,selectedSled);saveCoins();renderShop();});}
      row.append(preview,info,button);list.append(row);
    }
  }
  function openShop(){if(state==='playing')return;state='shop';renderShop();$('homeScreen').classList.add('hidden');$('gameOverScreen').classList.add('hidden');$('shopScreen').classList.remove('hidden');}
  function setKey(key,down){if(key==='ArrowLeft'||key.toLowerCase()==='a')keys.left=down;if(key==='ArrowRight'||key.toLowerCase()==='d')keys.right=down;}
  document.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();setKey(e.key,true);});
  document.addEventListener('keyup',e=>setKey(e.key,false));
  window.addEventListener('blur',()=>{keys.left=false;keys.right=false;});
  function bindHold(id,dir){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();if(dir<0)keys.left=true;else keys.right=true;});['pointerup','pointerleave','pointercancel'].forEach(t=>b.addEventListener(t,()=>{if(dir<0)keys.left=false;else keys.right=false;}));}
  bindHold('leftButton',-1);bindHold('rightButton',1);
  $('playButton').addEventListener('click',startGame);$('retryButton').addEventListener('click',startGame);$('homeButton').addEventListener('click',goHome);$('shopButton').addEventListener('click',openShop);$('closeShopButton').addEventListener('click',goHome);
  saveCoins();initGame();render(16);
})();
