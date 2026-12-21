const T=AFRAME.THREE;
const $=id=>document.getElementById(id);

export class Feedback {
  constructor(scene) {
    this.canvas=document.createElement('canvas');
    this.canvas.width=768;
    this.canvas.height=224;
    this.ctx=this.canvas.getContext('2d');
    this.texture=new T.CanvasTexture(this.canvas);
    this.texture.colorSpace=T.SRGBColorSpace;
    const panel=new T.Mesh(new T.PlaneGeometry(2.9,.846),new T.MeshBasicMaterial({
      map:this.texture,transparent:true,depthWrite:false,fog:false
    }));
    panel.scale.setScalar(.68);
    panel.visible=false;
    panel.material.depthTest=false;
    panel.renderOrder=1;
    scene.add(panel);
    this.panel=panel;
    this.lastHud='';
    this.particles=Array.from({length:20},()=>{
      const mesh=new T.Mesh(new T.BoxGeometry(.021,.021,.075),new T.MeshBasicMaterial({color:0xffce64}));
      mesh.visible=false;
      scene.add(mesh);
      return {mesh,velocity:new T.Vector3(),life:0};
    });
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
      catch:[520,171,.24,.19], bell:[660,655,.65,.12], win:[530,880,.70,.15],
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
    if (['hit','catch','win','bell'].includes(kind)) {
      const crowd=this.crowdGain.gain;
      crowd.cancelScheduledValues(now);
      crowd.setTargetAtTime(kind==='win'?.34:.22,now,.12);
      crowd.setTargetAtTime(.11,now+.29,kind==='win'?.9:.38);
    }
  }

  burst(point, color, count=9) {
    for (const part of this.particles.filter(item=>!item.life).slice(0,count)) {
      part.mesh.position.copy(point);
      part.mesh.material.color.setHex(color);
      part.velocity.set((Math.random()-.5)*3.6,.4+Math.random()*2.6,(Math.random()-.5)*3.1);
      part.mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),part.velocity.clone().normalize());
      part.life=.18+Math.random()*.20;
      part.mesh.scale.setScalar(1);
      part.mesh.visible=true;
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
    for (const part of this.particles) {
      if (!part.life) continue;
      part.life=Math.max(0,part.life-dt);
      part.mesh.visible=part.life>0;
      part.mesh.position.addScaledVector(part.velocity,dt);
      part.velocity.y-=7*dt;
      part.mesh.scale.setScalar(Math.min(1,part.life*8));
    }
    const {health,wins,round,time,message,mode}=state;
    const seconds=Math.ceil(time);
    const clock='0:'+String(seconds).padStart(2,'0');
    const key=[Math.ceil(health[0]),Math.ceil(health[1]),...wins,round,clock,message,mode,xr].join('|');
    if (key===this.lastHud) return;
    this.lastHud=key;
    $('round').textContent='ROUND '+round+' / 3';
    $('timer').textContent=clock;
    $('player-health').value=health[0];
    $('robot-health').value=health[1];
    $('player-wins').textContent=wins[0];
    $('robot-wins').textContent=wins[1];
    $('feedback').textContent=message;
    if (!xr) return;
    const c=this.ctx;
    c.clearRect(0,0,768,224);
    c.fillStyle='#081322';
    c.fillRect(0,0,768,224);
    c.fillStyle='#365268';
    c.fillRect(0,0,768,4);
    c.font='bold 24px sans-serif';
    c.fillStyle='#dbf8ff';
    c.textAlign='left';
    c.fillText('YOU   '+wins[0],31,52);
    c.textAlign='right';
    c.fillText('FLUX-09   '+wins[1],737,52);
    c.textAlign='center';
    c.font='bold 23px sans-serif';
    c.fillText('ROUND '+round+' / 3',384,45);
    c.font='bold 40px sans-serif';
    c.fillText(clock,384,91);
    for (let i=0;i<2;i++) {
      const x=i?489:31;
      c.fillStyle='#304055';
      c.fillRect(x,69,248,15);
      c.fillStyle=i?'#ff8051':'#69f9ed';
      c.fillRect(x,69,248*health[i]/100,15);
    }
    c.font='bold 36px sans-serif';
    c.fillStyle='#69f9ed';
    c.fillText(message || (mode==='ready'?'STEEL FISTS VR':''),384,145);
    c.font='23px sans-serif';
    c.fillStyle='#deedff';
    if (mode==='ready') {
      c.fillText('Press trigger to start',384,181);
      c.fillText('Raise gloves to block · Grip to catch',384,209);
    }
    if (mode==='done') c.fillText('Press trigger for a rematch',384,192);
    this.texture.needsUpdate=true;
  }
}

