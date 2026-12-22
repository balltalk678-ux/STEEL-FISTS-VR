// Original eight-bar entrance theme. Render once, then play a single stereo
// source at 144 BPM. One sixteenth is exactly 2,500 samples at 24 kHz.
const RATE=24000, STEP=2500, TAU=Math.PI*2;
const frequency=midi=>440*2**((midi-69)/12);

function renderTheme() {
  const length=8*16*STEP;
  const left=new Float32Array(length), right=new Float32Array(length);
  const lead=new Float32Array(length);
  let seed=47;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
  function sample(seconds,fn) {
    const data=new Float32Array(seconds*RATE);
    for (let i=0;i<data.length;i++) data[i]=fn(i/RATE);
    return data;
  }
  const kick=sample(.39,t=>{
    const drum=Math.sin(TAU*(52*t+3.8*(1-Math.exp(-49*t))));
    return Math.tanh(2.8*drum)*Math.exp(-8*t)+noise()*.25*Math.exp(-320*t);
  });
  const snare=sample(.32,t=>{
    const skin=Math.sin(TAU*(185*t+.68*(1-Math.exp(-86*t))));
    return skin*.63*Math.exp(-25*t)+noise()*Math.exp(-12*t);
  });
  let previous=0;
  const hat=sample(.19,t=>{
    const white=noise(), metal=(white-previous)*.55;
    previous=white;
    return metal*Math.exp(-22*t);
  });

  // Cache pitches so repeated bass pulses and paired brass stabs are cheap.
  const notes=new Map();
  function note(pitch) {
    if (notes.has(pitch)) return notes.get(pitch);
    const bass=pitch<48, hz=frequency(pitch), duration=bass ? .23 : .58;
    const wave=sample(duration,t=>{
      const phase=TAU*t*hz;
      const body=Math.sin(phase)+.56*Math.sin(phase*2.004)+.34*Math.sin(phase*3);
      const edge=Math.sin(phase*4.01)+.55*Math.sin(phase*5);
      const attack=Math.min(1,t*(bass?130:70));
      const env=attack*Math.exp(-t*(bass?7:4))*Math.min(1,(duration-t)*32);
      return Math.tanh(body+.42*edge*Math.exp(-t*9))*env;
    });
    notes.set(pitch,wave);
    return wave;
  }

  // Write across the loop seam so cymbal and delay tails never cut off.
  function stamp(dest,step,wave,gain) {
    let index=step*STEP;
    for (let i=0;i<wave.length;i++) {
      if (index>=length) index-=length;
      dest[index++]+=wave[i]*gain;
    }
  }
  const roots=[38,38,34,36,38,41,34,36];
  for (let bar=0;bar<8;bar++) {
    const start=bar*16, root=roots[bar];
    for (const j of [0,3,6,8,10]) stamp(left,start+j,kick,j===3 ? .54 : .87);
    for (const j of [4,12]) stamp(left,start+j,snare,.63);
    for (let j=0;j<16;j++) stamp(left,start+j,hat,j%4===2 ? .24 : j%2 ? .048 : .11);
    for (const j of [1,3,6,7,9,11,14]) stamp(left,start+j,note(root),.43);
    if (bar%4===3) {
      for (let j=13;j<16;j++) stamp(left,start+j,snare,(j-11)*.116);
    }
    const riff=bar%2 ? [[0,0],[4,7],[7,5],[10,7],[14,12]] : [[0,0],[3,0],[6,7],[11,12]];
    for (const [step,offset] of riff) {
      const pitch=root+24+offset;
      stamp(lead,start+step,note(pitch),.32);
      stamp(lead,start+step,note(pitch-12),.24);
    }
  }
  for (let i=0;i<length;i++) {
    const centre=left[i]+lead[i];
    left[i]=.39*Math.tanh(centre+lead[(i+length-3*STEP)%length]*.32);
    right[i]=.39*Math.tanh(centre+lead[(i+length-5*STEP)%length]*.28);
  }
  return [left,right];
}

// This same static module also runs as a short-lived worker. Transfer the
// channels without copying or blocking the main menu and tracked frames.
if (typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope) {
  const channels=renderTheme();
  self.postMessage(channels,channels.map(channel=>channel.buffer));
  self.close();
}

export class WalkoutSound {
  constructor(feedback) {
    this.feedback=feedback;
    if (!window.AudioContext && !window.webkitAudioContext) return;
    const ready=channels=>{
      this.channels=channels;
      this.playTheme();
    };
    const fallback=()=>ready(renderTheme());
    try {
      const worker=new Worker(import.meta.url,{type:'module'});
      worker.onmessage=event=>ready(event.data);
      worker.onerror=event=>{
        event.preventDefault();
        worker.terminate();
        fallback();
      };
    } catch {
      // Some embedded browsers restrict module workers.
      window.setTimeout(fallback,0);
    }
  }

  playTheme() {
    // An immediate start may precede the worker, or the player may have
    // skipped while it was rendering. Only play on a live walkout source.
    if (!this.music || this.music.buffer) return;
    if (!this.theme) {
      if (!this.channels) return;
      this.theme=this.ctx.createBuffer(2,this.channels[0].length,RATE);
      this.channels.forEach((samples,i)=>this.theme.copyToChannel(samples,i));
      this.channels=null;
    }
    this.music.buffer=this.theme;
    this.music.start();
  }

  start() {
    if (this.music) return;
    const ctx=this.ctx=this.feedback.audio;
    if (!ctx || ctx.state==='closed') return;
    const now=ctx.currentTime;
    this.effects=ctx.createGain();
    this.effects.connect(ctx.destination);
    const music=this.music=ctx.createBufferSource();
    const mix=this.mix=ctx.createGain();
    const gate=this.gate=ctx.createBiquadFilter();
    music.loop=true;
    gate.frequency.value=2550;
    mix.gain.value=0;
    mix.gain.setTargetAtTime(.88,now,.025);
    music.connect(gate).connect(mix).connect(ctx.destination);
    this.playTheme();

    // Layer a higher, widening roar over the existing low stadium rumble.
    const fans=this.fans=ctx.createBufferSource();
    const roar=this.roar=ctx.createGain();
    const room=this.room=ctx.createBiquadFilter();
    fans.buffer=this.feedback.noise;
    fans.loop=true;
    room.type='bandpass';
    room.frequency.value=590;
    room.Q.value=1.3;
    roar.gain.value=.055;
    fans.connect(room).connect(roar).connect(ctx.destination);
    fans.start(now,.64);
    this.revealed=false;
    this.progress=0;
    this.nextClick=now;
  }

  update(dt,progress) {
    if (!this.music || this.revealed || Math.abs(progress-this.progress)<.025) return;
    this.progress=progress;
    const now=this.ctx.currentTime;
    this.roar.gain.setTargetAtTime(.055+progress*.18,now,.18);
    this.room.frequency.setTargetAtTime(590+progress*510,now,.2);
    this.gate.frequency.setTargetAtTime(2550+progress*4200,now,.2);
  }

  // One-shot pitch sweeps or filtered air. Web Audio schedules all envelopes
  // without timers, and sources self-stop even when rendering is paused.
  sweep(type,from,to,level,duration,attack=.005,delay=0) {
    const ctx=this.ctx;
    const start=ctx.currentTime+delay;
    const gain=ctx.createGain();
    let source, pitch;
    if (type==='air') {
      source=ctx.createBufferSource();
      source.buffer=this.feedback.noise;
      source.loop=true;
      const filter=ctx.createBiquadFilter();
      filter.type='bandpass';
      filter.Q.value=.9;
      pitch=filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source=ctx.createOscillator();
      source.type=type;
      pitch=source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from,start);
    pitch.exponentialRampToValueAtTime(to,start+duration*.8);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(level,start+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    gain.connect(this.effects || ctx.destination);
    source.start(start);
    source.stop(start+duration);
  }

  shutter() {
    if (!this.music || this.ctx.currentTime<this.nextClick) return;
    this.nextClick=this.ctx.currentTime+.15;
    this.sweep('air',6000,1200,.19,.05,.002);
    this.sweep('air',2500,530,.18,.07,.002,.048);
    this.sweep('triangle',1340,640,.055,.043);
  }

  reveal() {
    if (!this.music || this.revealed) return;
    this.revealed=true;
    const now=this.ctx.currentTime;
    this.gate.frequency.setTargetAtTime(10500,now,.12);
    this.room.frequency.setTargetAtTime(1350,now,.2);
    this.roar.gain.setTargetAtTime(.32,now,.24);
    this.roar.gain.setTargetAtTime(.21,now+1.2,.56);
    this.sweep('air',4600,840,.24,1.45,.045);
    this.sweep('sine',125,43,.24,1.4);
    this.sweep('sine',1080,1460,.028,.54,.11,.32);
  }

  launch() {
    if (!this.music) return;
    this.mix.gain.setTargetAtTime(.56,this.ctx.currentTime,.23);
    this.sweep('triangle',177,39,.28,.64);
    this.sweep('air',2400,370,.24,.52);
    this.sweep('air',270,3900,.36,2.65,1.98);
    this.sweep('sine',87,587,.091,2.27,.79);
  }

  land(skipped) {
    if (!this.music) return;
    const now=this.ctx.currentTime;
    // One fader silences all intro cues, even a shutter or ascent still in
    // progress when the player skips. Countdown hits bypass this fader.
    this.effects.gain.setTargetAtTime(0,now,.022);
    this.effects=null;
    this.mix.gain.setTargetAtTime(0,now,skipped ? .038 : .19);
    if (this.music.buffer) this.music.stop(now+1.1);
    this.music=null;
    this.roar.gain.cancelScheduledValues(now);
    this.roar.gain.setTargetAtTime(.26,now,.12);
    this.roar.gain.setTargetAtTime(0,now+2.6,.59);
    this.fans.stop(now+5.4);
    if (!skipped) {
      this.sweep('sine',145,32,.38,.93);
      this.sweep('air',1680,140,.29,.45);
      this.sweep('triangle',194,74,.14,.52,.006,.05);
    }
  }

  count(number) {
    if (!this.ctx || this.ctx.state==='closed') return;
    const hz=[587,440,392,294][number];
    this.sweep('triangle',hz,hz,.13,number ? .44 : .7);
    this.sweep('sine',number?119:176,49,number ? .17 : .26,.44);
  }
}
