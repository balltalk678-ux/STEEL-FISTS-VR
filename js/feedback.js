import {difficulties} from './difficulty.js';
const T=AFRAME.THREE;
const $=id=>document.getElementById(id);
const BLUE='#32deff', ORANGE='#ff5628', WHITE='#f5f5eb';
const INK='rgba(5,12,25,.95)';
const SPARK_AXIS=new T.Vector3(0,0,1);
const SPARK_COUNT=20;

// Draw the entire VR overlay into one texture, only when a value changes.
function plate(c,fill,points) {
  c.beginPath();
  c.moveTo(points[0],points[1]);
  for (let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1]);
  c.closePath();
  c.fillStyle=fill;
  c.fill();
}

function headline(c,text,x,y,size,colour,align='center') {
  c.save();
  c.translate(x,y);
  c.transform(1,0,-.14,1,0,0);
  c.font=size+'px Anton, sans-serif';
  c.textAlign=align;
  c.fillStyle=colour;
  c.fillText(text,0,0);
  c.restore();
}

function fighter(c,right,health,wins) {
  const colour=right ? ORANGE : BLUE;
  c.save();
  // Mirror the health rails so damage always drains away from the timer.
  if (right) {
    c.translate(960,0);
    c.scale(-1,1);
  }
  plate(c,INK,[4,12,388,12,370,100,22,100]);
  plate(c,colour,[4,12,15,12,33,100,22,100]);
  c.transform(1,0,-.21,1,42,64);
  c.fillStyle='#34435a';
  c.fillRect(0,0,322,24);
  const length=322*health/100;
  c.fillStyle=colour;
  c.fillRect(0,0,length,24);
  c.fillStyle='rgba(255,255,255,.42)';
  c.fillRect(0,0,length,4);
  c.fillStyle='#0a1526';
  for (let i=1;i<10;i++) c.fillRect(i*32.2,0,3,24);
  for (let i=0;i<2;i++) {
    const x=295-i*34;
    c.fillStyle=i<wins ? colour : '#50617b';
    c.fillRect(x,-38,25,22);
    if (i>=wins) {
      c.fillStyle='#101c30';
      c.fillRect(x+3,-35,19,16);
    }
  }
  c.restore();
  if (right) headline(c,'FLUX-09',918,53,34,WHITE,'right');
  else headline(c,'YOU',34,53,34,WHITE,'left');
}

function scoreboard(c,health,wins,round,clock) {
  fighter(c,false,health[0],wins[0]);
  fighter(c,true,health[1],wins[1]);
  plate(c,'#74849a',[376,6,584,6,561,112,399,112]);
  plate(c,'#081121',[380,9,580,9,558,108,402,108]);
  c.textAlign='center';
  c.font='800 25px Oxanium, sans-serif';
  c.fillStyle='#cbd9ed';
  c.fillText('ROUND '+round+' / 3',480,38,175);
  headline(c,clock,475,96,54,WHITE);
}

function announcement(c,message) {
  if (!message) return;
  const hurt=message.startsWith('HIT ') || message==='ROUND LOST' || message==='FLUX BLOCKED';
  const accent=hurt ? ORANGE : BLUE;
  c.font='42px Anton, sans-serif';
  const half=c.measureText(message).width/2+32;
  c.save();
  c.translate(480,127);
  plate(c,INK,[-half+12,0,half+12,0,half,66,-half,66]);
  for (const x of [-half-13,half+6]) {
    plate(c,accent,[x+12,0,x+19,0,x+7,66,x,66]);
  }
  headline(c,message,-4,51,42,WHITE);
  c.restore();
}

const routeCards={
  tunnel:['01   /   BACKSTAGE','The Steel Dome'],
  reveal:['02   /   MAIN EVENT','Reach the launch pad'],
  launch:['03   /   RING ENTRY','Takeoff']
};

function routePanel(c,phase,step,stationary) {
  const [leg,label]=routeCards[phase];
  const tint=phase==='tunnel'?BLUE:ORANGE;
  plate(c,INK,[75,12,889,12,862,158,48,158]);
  plate(c,tint,[75,12,85,12,58,158,48,158]);
  c.fillStyle=tint;
  c.font='800 23px Oxanium,sans-serif';
  c.textAlign='left';
  c.fillText(leg,108,48);
  headline(c,label.toUpperCase(),100,104,42,WHITE,'left');
  c.fillStyle='#b3c8df';
  c.font='700 24px Oxanium,sans-serif';
  c.fillText(phase==='launch' ? 'Look down at the ring' : stationary ? 'Stationary mode' : 'Left stick to walk',94,136);
  plate(c,'#354461',[78,151,862,151,861,158,77,158]);
  c.fillStyle=tint;
  c.fillRect(78,151,783*step/40,7);
  plate(c,'#2a3652',[572,40,843,40,828,125,557,125]);
  headline(c,'A / X    SKIP WALKOUT',699,94,30,WHITE);
}

function countPanel(c,message) {
  const wide=message==='FIGHT'?172:68;
  c.save();
  c.translate(480,178);
  plate(c,INK,[-wide+11,-58,wide+11,-58,wide-11,57,-wide-11,57]);
  for(const x of [-wide-22,wide+10]) plate(c,ORANGE,[x+20,-58,x+32,-58,x+10,57,x-2,57]);
  headline(c,message,-4,39,90,WHITE);
  c.restore();
}

function menu(c,result,selected,wins,shine) {
  const accent=selected.color;
  const boss=selected.name==='Impossible';
  const metal=c.createLinearGradient(0,4,0,276);
  metal.addColorStop(0,boss?'#5a0a21':'#23334a');
  metal.addColorStop(.45,boss?'#240819':'#101c31');
  metal.addColorStop(1,INK);
  plate(c,metal,[12,4,948,4,916,276,44,276]);
  plate(c,accent,[12,4,948,4,947,10,13,10]);
  for (const x of [48,736]) {
    for (let i=0;i<6;i++) {
      const left=x+i*29;
      plate(c,accent,[left+9,30,left+26,30,left+17,65,left,65]);
    }
  }
  const title=result ? result+'   '+wins[0]+' – '+wins[1] : 'STEEL FISTS VR';
  headline(c,title,478,67,47,WHITE);
  c.textAlign='center';
  c.font='700 26px Oxanium, sans-serif';
  c.fillStyle='#ccdaed';
  c.fillText('Difficulty   /   Right stick up or down',480,106);
  difficulties.forEach((level,i)=>{
    const x=58+i*212;
    const active=level===selected;
    const fill=level.name==='Impossible'?'#471021':'#24324b';
    plate(c,active?accent:fill,[x+10,122,x+206,122,x+196,191,x,191]);
    c.save();
    c.clip();
    plate(c,'#ffffff12',[x,122,x+206,122,x+206,139,x,170]);
    if (active && shine>0) {
      const left=x+210-shine*32;
      plate(c,'#ffffff66',[left+20,122,left+59,122,left+39,191,left,191]);
    }
    c.restore();
    plate(c,level.color,[x+1,186,x+197,186,x+196,191,x,191]);
    headline(c,level.name.toUpperCase(),x+100,169,32,active?'#060d1b':WHITE);
  });
  c.fillStyle=WHITE;
  c.font='800 28px Oxanium, sans-serif';
  c.fillText(result?'Press trigger for a rematch':'Press trigger to start',480,230);
  c.font='600 23px Oxanium, sans-serif';
  c.fillStyle='#ccdaed';
  c.fillText('B: main menu',480,260);
}

export class Feedback {
  constructor(scene) {
    this.canvas=document.createElement('canvas');
    this.canvas.width=960;
    this.canvas.height=280;
    this.ctx=this.canvas.getContext('2d');
    this.texture=new T.CanvasTexture(this.canvas);
    this.texture.colorSpace=T.SRGBColorSpace;
    this.texture.generateMipmaps=false;
    this.texture.minFilter=T.LinearFilter;
    const panel=new T.Mesh(new T.PlaneGeometry(2.9,.846),new T.MeshBasicMaterial({
      map:this.texture,transparent:true,depthWrite:false,fog:false
    }));
    panel.scale.setScalar(.68);
    panel.visible=false;
    panel.material.depthTest=false;
    panel.renderOrder=1;
    scene.add(panel);
    this.panel=panel;
    this.lastHud={};
    this.selectionTime=0;
    this.reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
    document.fonts.ready.then(()=>{ this.lastHud={}; });

    this.sparks=new T.InstancedMesh(
      new T.BoxGeometry(.021,.021,.075),new T.MeshBasicMaterial(),SPARK_COUNT
    );
    this.sparks.visible=false;
    this.sparks.frustumCulled=false;
    this.sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this.sparks);
    this.particles=Array.from({length:SPARK_COUNT},()=>({
      pose:new T.Object3D(), velocity:new T.Vector3(), color:new T.Color(), life:0
    }));
    this.direction=new T.Vector3();
  }

  unlock() {
    if (!this.audio) {
      const Audio=window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const ctx=this.audio=new Audio();
      const buffer=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
      const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
      const gain=this.crowdGain=ctx.createGain();
      gain.gain.value=.11;
      filter.type='bandpass';
      filter.frequency.value=410;
      filter.Q.value=.5;
      source.buffer=buffer;
      source.loop=true;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      const waves=ctx.createOscillator(), depth=ctx.createGain();
      waves.frequency.value=.41;
      depth.gain.value=.027;
      waves.connect(depth).connect(gain.gain);
      waves.start();
    }
    if (this.audio.state==='suspended') this.audio.resume().catch(()=>{});
  }

  play(kind) {
    const ctx=this.audio;
    if (!ctx || ctx.state!=='running') return;
    const now=ctx.currentTime;
    const settings={
      hit:[138,48,.18,.33], hurt:[90,36,.18,.30], block:[277,122,.12,.16],
      bell:[660,655,.65,.12], win:[530,880,.70,.15],
      miss:[219,91,.09,.07]
    };
    const [start,end,duration,volume]=settings[kind];
    const tone=ctx.createOscillator(), gain=ctx.createGain();
    tone.type=kind==='bell' ? 'sine' : 'triangle';
    tone.frequency.setValueAtTime(start,now);
    tone.frequency.exponentialRampToValueAtTime(end,now+duration*.82);
    gain.gain.setValueAtTime(volume,now);
    gain.gain.exponentialRampToValueAtTime(.001,now+duration);
    tone.connect(gain).connect(ctx.destination);
    tone.start(now);
    tone.stop(now+duration);
    if (kind!=='bell' && kind!=='win') {
      const brush=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), air=ctx.createGain();
      filter.type='bandpass';
      filter.frequency.value=kind==='block' ? 1680 : 760;
      filter.Q.value=.7;
      brush.buffer=this.noise;
      air.gain.setValueAtTime(volume*.55,now);
      air.gain.exponentialRampToValueAtTime(.001,now+duration);
      brush.connect(filter).connect(air).connect(ctx.destination);
      brush.start(now,Math.random());
      brush.stop(now+duration);
    }
    if (['hit','win','bell'].includes(kind)) {
      const crowd=this.crowdGain.gain;
      crowd.cancelScheduledValues(now);
      crowd.setTargetAtTime(kind==='win'?.34:.22,now,.12);
      crowd.setTargetAtTime(.11,now+.29,kind==='win'?.9:.38);
    }
  }

  burst(point, color, count=9) {
    for (const part of this.particles) {
      if (count<=0) break;
      if (part.life) continue;
      part.pose.position.copy(point);
      part.color.setHex(color);
      part.velocity.set((Math.random()-.5)*3.6,.4+Math.random()*2.6,(Math.random()-.5)*3.1);
      part.pose.quaternion.setFromUnitVectors(SPARK_AXIS,this.direction.copy(part.velocity).normalize());
      part.life=.18+Math.random()*.20;
      count--;
    }
  }

  updateSparks(dt) {
    // Pack only the live sparks into the batch, including overlapping hits.
    let count=0;
    for (const part of this.particles) {
      if (!part.life) continue;
      part.life=Math.max(0,part.life-dt);
      if (!part.life) continue;
      part.pose.position.addScaledVector(part.velocity,dt);
      part.velocity.y-=7*dt;
      part.pose.scale.setScalar(Math.min(1,part.life*8));
      part.pose.updateMatrix();
      this.sparks.setMatrixAt(count,part.pose.matrix);
      this.sparks.setColorAt(count,part.color);
      count++;
    }
    this.sparks.count=count;
    this.sparks.visible=count>0;
    if (count) {
      this.sparks.instanceMatrix.needsUpdate=true;
      this.sparks.instanceColor.needsUpdate=true;
    }
  }

  update(dt,state,input) {
    const {xr,head,roomReady,locomotion}=input;
    this.panel.visible=xr && roomReady;
    if (this.panel.visible) {
      const {forward}=locomotion;
      this.panel.position.copy(head).addScaledVector(forward,2.3);
      this.panel.position.y+=.79;
      this.panel.rotation.y=Math.atan2(-forward.x,-forward.z);
    }
    this.updateSparks(dt);
    const {health,wins,round,time,message,mode}=state;
    const selected=state.difficulty.selected;
    const seconds=Math.ceil(time);
    const hud=this.lastHud;
    const walking=mode==='walkout';
    const phase=walking ? state.walkout.phase : '';
    const step=walking ? Math.round(state.walkout.progress*40) : 0;
    const cue=(state.walkout.countdown && /^[123]$/.test(message)) || (round===1 && message==='FIGHT');
    // Eight texture updates for a selection sweep, none during a fight.
    const picking=xr && (mode==='ready' || mode==='done');
    const navigation=picking && state.vrMenu?.visible ? state.vrMenu.key : ''; 
    if (!picking || this.reduceMotion.matches) this.selectionTime=0;
    else if (hud.selected!==selected) this.selectionTime=.35;
    else this.selectionTime=Math.max(0,this.selectionTime-dt);
    const shine=Math.ceil(this.selectionTime*20);
    if (hud.player===health[0] && hud.robot===health[1] &&
        hud.playerWins===wins[0] && hud.robotWins===wins[1] &&
        hud.round===round && hud.seconds===seconds && hud.message===message &&
        hud.mode===mode && hud.xr===xr && hud.selected===selected && hud.shine===shine &&
        hud.phase===phase && hud.step===step && hud.navigation===navigation) return;
    this.lastHud={
      player:health[0], robot:health[1], playerWins:wins[0], robotWins:wins[1],
      round, seconds, message, mode, xr, selected, shine, phase, step, navigation
    };
    const label=$('feedback');
    label.toggleAttribute('data-cue',cue);
    if (cue && !xr && !this.reduceMotion.matches && message!==hud.message) {
      label.animate([{transform:'skewX(-9deg) scale(1.3)'},{transform:'skewX(-9deg)'}],{duration:240,easing:'ease-out'});
    }
    const c=this.ctx;
    if (walking) {
      if (xr) {
        c.clearRect(0,0,this.canvas.width,this.canvas.height);
        routePanel(c,phase,step,locomotion.speed===0);
        this.texture.needsUpdate=true;
      } else {
        if (phase!==hud.phase || hud.xr) {
          $('route').dataset.phase=phase;
          [$('leg').textContent,$('destination').textContent]=routeCards[phase];
        }
        $('travel').style.transform='scaleX('+step/40+')';
      }
      return;
    }
    const clock='0:'+String(seconds).padStart(2,'0');
    $('round').textContent='ROUND '+round+' / 3';
    $('timer').textContent=clock;
    $('player-health').value=health[0];
    $('robot-health').value=health[1];
    for (const [i,id] of ['player-wins','robot-wins'].entries()) {
      const score=$(id);
      score.textContent=wins[i];
      score.dataset.wins=wins[i];
    }
    $('feedback').textContent=message;
    if (!xr) return;
    c.clearRect(0,0,this.canvas.width,this.canvas.height);
    if (navigation) {
      state.vrMenu.draw(this);
    } else if (picking) {
      menu(c,mode==='done' ? message : '',selected,wins,shine);
    } else {
      scoreboard(c,health,wins,round,clock);
      if (cue) countPanel(c,message);
      else announcement(c,message);
    }
    this.texture.needsUpdate=true;
  }
}

