import {makeBatch} from './arena.js';
import {paint,emblem,text,haloArt} from './arena-art.js';
import {buildCrew} from './walkout-crew.js';

const T=AFRAME.THREE;
const INK=0x091024, STEEL=0x354465, BLUE=0x35dbff, ORANGE=0xff5325;
const white='#f9fbff', blue='#53dfff', ember='#ff5824';

function ribbon(c,w,h) {
  const ramp=c.createLinearGradient(0,0,w,h);
  ramp.addColorStop(0,'#084882');
  ramp.addColorStop(.5,'#080e29');
  ramp.addColorStop(1,'#921b12');
  c.fillStyle=ramp;
  c.fillRect(0,0,w,h);
  for (let i=0;i<6;i++) {
    c.fillStyle=i%2?'#ff7b40':'#ed4612';
    c.fillRect(w-14-i*13,0,7,h);
  }
  emblem(c,63,h/2,77,ember);
  text(c,'FIGHT NIGHT',w*.54,h*.52,h*.68,white,w*.6);
  c.fillStyle='#04061744';
  for(let y=0;y<h;y+=4) c.fillRect(0,y,w,1);
}

// Baked reflections in the ribbed walkway, one shared strip for each bay.
function tread(c,w,h) {
  const light=c.createLinearGradient(0,0,w,0);
  for(const [x,color] of [[0,'#050917'],[.26,'#0b1125'],[.31,'#206194'],[.36,'#193857'],
    [.5,'#1c253d'],[.64,'#3a2131'],[.69,'#87362b'],[.74,'#110e1a'],[1,'#050917']]) {
    light.addColorStop(x,color);
  }
  c.fillStyle=light;
  c.fillRect(0,0,w,h);
  for(let i=0;i<h;i+=3) {
    c.fillStyle=i%2?'#b8ecff13':'#050d273d';
    c.fillRect(0,i,w,1);
  }
  for(const x of [.32,.68]) {
    c.fillStyle=x<.5 ? blue:ember;
    c.fillRect(w*x-2,0,4,h);
    for(let y=6;y<h;y+=19) c.fillRect(w*x+(x<.5?-13:6),y,7,9);
  }
  c.fillStyle='#030616';
  c.fillRect(0,0,w,3);
  for(const x of [.36,.64]) {
    c.fillRect(w*x,0,2,h);
    for(const y of [8,h-10]) c.fillRect(w*x+(x<.5?6:-8),y,4,4);
  }
  c.lineWidth=6;
  for(const y of [104,137,170]) {
    c.strokeStyle=y===104?white:y===137?blue:'#4285c8';
    c.beginPath();
    c.moveTo(w*.45,y);c.lineTo(w/2,y-26);c.lineTo(w*.55,y);
    c.stroke();
  }
}

function doorArt(c,w,h) {
  c.fillStyle='#111936';
  c.fillRect(0,0,w,h);
  for (const side of [-1,1]) {
    const center=w/2+side*w/4;
    const x=center-w/4;
    const color=side<0?blue:ember;
    const wash=c.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,color);
    wash.addColorStop(.5,'#0b1129');
    wash.addColorStop(1,'#172436');
    c.fillStyle=wash;c.fillRect(x+12,0,w/2-24,h);
    c.fillStyle='#050e24';
    c.fillRect(x+16,18,w/2-32,h-45);
    for(let i=0;i<15;i++) {
      c.fillStyle=color+'22';
      c.fillRect(x+24,26+i*31,w/2-48,12);
    }
    emblem(c,center,170,162,color);
    text(c,side<0?'STEEL':'FISTS',center,325,106,white,196);
    c.fillStyle=color;
    c.fillRect(center-78,405,156,8);
    c.fillRect(side<0?w/2-6:w/2+1,0,5,h);
  }
}

function buildDoors(parent) {
  const art=paint(640,512,doorArt);
  const material=new T.MeshBasicMaterial({map:art,side:T.DoubleSide});
  const doors=[-1,1].map(side=>{
    const geo=new T.PlaneGeometry(1.8,2.8);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*.5+(side>0?.5:0));
    const door=new T.Mesh(geo,material);
    door.position.set(.9*side,1.4,8.75);
    parent.add(door);
    return door;
  });
  return open=>{
    doors[0].position.x=-(doors[1].position.x=.9+1.86*open);
    for(const door of doors) door.visible=open<1;
  };
}

export function buildTunnel(parent) {
  const unit=new T.BoxGeometry(1,1,1);
  const plane=new T.PlaneGeometry(1,1);
  const metal=makeBatch(unit,new T.MeshStandardMaterial({roughness:.49,metalness:.45}));
  const leds=makeBatch(unit,new T.MeshBasicMaterial());
  const wash=makeBatch(plane,new T.MeshBasicMaterial({map:haloArt(),transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  const walls=makeBatch(plane,new T.MeshBasicMaterial({map:paint(512,112,ribbon)}));
  const floor=makeBatch(plane,new T.MeshBasicMaterial({map:paint(512,256,tread)}));
  const lights=makeBatch(unit,new T.MeshBasicMaterial());
  const center=14.1, depth=10.8;
  metal.add(0,3.32,center,5.4,.14,depth,INK);
  metal.add(0,1.62,19.5,5.4,3.3,.15,INK);
  walls.add(0,1.75,19.4,4.25,1,1,0xffffff,Math.PI);
  for(let j=0;j<7;j++) {
    const z=8.7+(j+.5)*depth/7;
    floor.add(0,0,z,5.3,depth/7+.001,1,0xffffff,0,-Math.PI/2);
    metal.add(0,3.17,z,3.86,.17,.52,STEEL);
    for(const dz of [-.1,.1]) leds.add(0,3.078,z+dz,1.78,.024,.074,0xe5faff);
    wash.add(0,3.04,z,4,.87,1,0x86b5ff,0,Math.PI/2);
    for(const side of [-1,1]) {
      const color=side<0 ? BLUE:ORANGE;
      const bank=side*Math.PI/4;
      metal.add(side*2.45,1.56,z,.13,3.15,.24,STEEL);
      metal.add(side*2.17,2.93,z,.92,.26,.25,STEEL,0,0,-bank);
      leds.add(side*2.1,2.79,z,.77,.06,.22,color,0,0,-bank);
      leds.add(side*2.36,1.61,z,.046,2.22,.1,color);
      wash.add(side*2.19,2.72,z+.13,1.5,1.5,1,color);
      metal.add(side*1.08,.425,z,.065,.85,.07,STEEL);
      lights.add(side*1.027,.72,z,.024,.075,.95,color);
    }
  }
  for(const side of [-1,1]) {
    const color=side<0?BLUE:ORANGE;
    metal.add(side*2.62,1.62,center,.14,3.25,depth,INK);
    metal.add(side*1.64,3.1,center,.3,.16,depth,STEEL);
    leds.add(side*1.64,3,center,.12,.06,depth,color);
    metal.add(side*1.085,.795,center,.09,.07,depth-.12,STEEL);
    metal.add(side*1.085,.68,center,.1,.14,depth-.12,INK);
    metal.add(side*1.085,.11,center,.09,.19,depth-.12,INK);
    for(let j=0;j<4;j++) {
      const z=10.08+2.55*j;
      metal.add(side*2.28,2.26,z,.13,.66,2.5,INK);
      walls.add(side*2.202,2.26,z,2.42,.554,1,0xffffff,-side*Math.PI/2);
      leds.add(side*2.2,1.95,z,.025,.022,2.45,color);
    }
    metal.add(side*2.23,1.55,8.63,.91,3.2,.3,STEEL);
    leds.add(side*1.766,1.43,8.81,.09,2.86,.08,color);
    leds.add(side*.96,2.68,8.81,1.6,.036,.06,color);
    wash.add(side*1.76,1.72,8.88,.88,5.65,1,color);
  }
  metal.add(0,2.99,8.62,5.4,.65,.36,INK);
  const header=new T.Mesh(new T.PlaneGeometry(3.46,.51),new T.MeshBasicMaterial({
    map:paint(640,96,(c,w,h)=>{
      c.fillStyle='#0b122b';c.fillRect(0,0,w,h);
      text(c,'THE STEEL DOME',320,51,62,white,417);
      for(const x of [64,576]) {
        emblem(c,x,47,63,ember);
      }
    })
  }));
  header.position.set(0,2.977,8.828);
  parent.add(header);
  for(const batch of [metal,leds,wash,walls,floor]) batch.build(parent);
  const running=lights.build(parent);
  const moveDoors=buildDoors(parent);
  const crew=buildCrew(parent);
  return (time,z)=>{
    moveDoors(T.MathUtils.smoothstep(12.22-z,0,2.62));
    running.material.color.setScalar(.62+.38*Math.cos(time*9.42));
    return crew(time);
  };
}
