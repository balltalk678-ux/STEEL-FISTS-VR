import {emblem,haloArt,paint,text} from './arena-art.js';

const T=AFRAME.THREE;
const TAU=2*Math.PI;
const WINDOW=900, CYCLE=2250;
const COLD=0x476587, CYAN=0x37eaff, AMBER=0xffac3d, MINT=0x66ffbf;

// Each board is defined in the puncher's own ring coordinates. The renderer,
// desktop aim and the host's collision tests all use these same centres.
const rush=[
  {x:-.315,y:-.137,z:-.203,radius:.134},
  {x:0,y:-.295,z:-.257,radius:.134},
  {x:.315,y:-.137,z:-.203,radius:.134}
];
const signal=[{x:0,y:-.245,z:-.24,radius:.157}];

function sequence(seed,n) {
  // At most 49 steps. Recompute from the round seed so reconnecting or
  // dropping a frame never changes the sequence or requires target packets.
  let index=seed%3;
  for(let i=0;i<n;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    index=(index+1+(seed>>>31))%3; // Never light the same lane twice.
  }
  return {index,seed};
}

function cue(mode,elapsed,seed) {
  if (!(elapsed>=0 && elapsed<45)) return null;
  const ms=Math.floor(elapsed*1000+1e-7);
  if (mode==='rush') {
    const id=Math.floor(ms/WINDOW);
    return {id,index:sequence(seed,id).index,remaining:WINDOW-ms%WINDOW,points:1};
  }
  if (mode!=='signal') return null;
  const id=Math.floor(ms/CYCLE);
  const wait=400+sequence(seed,id+1).seed%901;
  const age=ms%CYCLE-wait;
  const points=age<0 || age>=WINDOW ? 0 : age<450 ? 3 : 1;
  return {id,index:0,remaining:WINDOW-age,points};
}

export function pad(mode,elapsed,seed,height) {
  const current=cue(mode,elapsed,seed);
  if (!current?.points) return null;
  const {id,index,points}=current;
  const p=mode==='rush' ? rush[index] : signal[0];
  return {x:p.x,y:height+p.y,z:p.z,radius:p.radius,id,points,hand:-1};
}

export function aim(mode,elapsed,seed,height) {
  // A jab started on WAIT passes below the pad even if GO appears mid-jab.
  return pad(mode,elapsed,seed,height) ?? {x:0,y:height-.66,z:.04};
}

// Bake the six face states just once. Labels and a checkmark distinguish
// the states even if two colours look similar through the headset.
function face(label,colour,bonus='') {
  const map=paint(256,256,c=>{
    c.translate(128,128);
    const fill=c.createRadialGradient(0,-40,0,0,0,128);
    fill.addColorStop(0,'#314365');
    fill.addColorStop(.7,'#071224');
    fill.addColorStop(1,'#020714');
    c.fillStyle=fill;
    c.fillRect(-128,-128,256,256);
    for(let y=-125;y<=125;y+=5) {
      c.fillStyle='#03092455';
      c.fillRect(-128,y,256,2);
    }
    c.strokeStyle=colour;
    c.lineWidth=9;
    c.beginPath(); c.arc(0,0,120,0,TAU); c.stroke();
    c.lineWidth=5;
    c.setLineDash([3,8]);
    c.beginPath(); c.arc(0,0,107,0,TAU); c.stroke();
    c.setLineDash([]);
    if (!label) {
      emblem(c,0,0,127,colour);
    } else if (label==='scored') {
      c.lineWidth=23;
      c.beginPath(); c.moveTo(-53,1); c.lineTo(-14,38); c.lineTo(58,-44); c.stroke();
    } else {
      text(c,label,1,bonus?-18:3,97,colour,166);
      if (bonus) text(c,bonus,0,60,38,'#ffffff',100);
    }
  });
  return new T.MeshBasicMaterial({map});
}

function shell() {
  // Revolve one padded, bevelled profile with a silver lip and dark gasket.
  const profile=[[0,-.42],[.72,-.42],[.87,-.36],[.99,-.19],[1,.12],
    [.98,.23],[.94,.26],[.95,.54],[.89,.65],[.8,.74],[0,.74]];
  const tones=[0x15203b,0x182442,0x354660,0x162039,0x10182f,0x8094b1,
    0x0c1734,0x435575,0xa3c6e5,0x091629,0x091629];
  const geo=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),32);
  geo.rotateX(Math.PI/2);
  const colours=[],colour=new T.Color();
  for(let i=0;i<geo.attributes.position.count;i++) {
    colour.setHex(tones[i%tones.length]);
    colours.push(colour.r,colour.g,colour.b);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  return geo;
}

export class ArcadeBoards {
  constructor(scene) {
    this.root=new T.Group();
    this.root.visible=false;
    scene.add(this.root);
    this.faces={
      idle:face('','#89a7cb'), hit:face('HIT','#55f6ff','+1'),
      wait:face('WAIT','#ffae41'), go:face('GO','#55f6ff','+3'),
      late:face('GO','#55f6ff','+1'), scored:face('scored','#65ffbe')
    };
    this.shells=new T.InstancedMesh(shell(),new T.MeshStandardMaterial({
      vertexColors:true,roughness:.46,metalness:.48
    }),6);
    // One batch for all inactive fronts and the team-coloured backs.
    this.badges=new T.InstancedMesh(new T.CircleGeometry(1,32),this.faces.idle,12);
    this.shells.frustumCulled=this.badges.frustumCulled=false;
    this.root.add(this.shells,this.badges);
    const screen=new T.CircleGeometry(.814,32).translate(0,0,.755);
    this.targets=[0,1].map(()=>{
      const target=new T.Mesh(screen,this.faces.idle);
      this.root.add(target);
      return target;
    });
    this.timer=new T.Mesh(new T.RingGeometry(.85,.91,64,1,Math.PI/2),
      new T.MeshBasicMaterial({color:CYAN}));
    this.timer.position.z=.75;
    this.glow=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial({
      map:haloArt(),transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    this.targets[0].add(this.timer,this.glow);
    this.poses=Array.from({length:6},()=>new T.Object3D());
    this.colour=new T.Color();
    this.piece=new T.Object3D();
  }

  layout(mode,localHeight,remoteHeight) {
    this.mode=mode;
    this.localHeight=localHeight;
    this.remoteHeight=remoteHeight;
    this.rear=null;
    const slots=mode==='rush' ? rush : signal;
    this.shells.count=slots.length*2;
    this.badges.count=this.shells.count*2;
    for(let i=0;i<this.shells.count;i++) {
      const remote=i>=slots.length;
      const spot=slots[i%slots.length], r=spot.radius;
      const body=this.poses[i];
      body.position.set(remote?-spot.x:spot.x,(remote?remoteHeight:localHeight)+spot.y,
        remote?-1.88-spot.z:spot.z);
      body.rotation.set(spot.y*.9,(remote?Math.PI:0)-spot.x,0,'YXZ');
      body.scale.setScalar(r);
      body.updateMatrix();
      this.shells.setMatrixAt(i,body.matrix);
      for(let side=0;side<2;side++) {
        const plate=this.piece;
        plate.position.set(0,0,side?-.426:.745);
        plate.rotation.y=side?Math.PI:0;
        plate.scale.setScalar(side?.72:.814);
        plate.updateMatrix();
        this.badges.setMatrixAt(i*2+side,plate.matrix.premultiply(body.matrix));
        this.badges.setColorAt(i*2+side,this.colour.setHex(side ? (remote?0xff8745:CYAN) : COLD));
      }
    }
    this.shells.instanceMatrix.needsUpdate=true;
    this.badges.instanceMatrix.needsUpdate=true;
    this.badges.instanceColor.needsUpdate=true;
  }

  // A green badge on the back of a rival's pad confirms their score.
  markRival(index) {
    if (this.rear===index) return;
    if (this.rear!==null) this.badges.setColorAt(this.rear,this.colour.setHex(0xff8745));
    if (index!==null) this.badges.setColorAt(index,this.colour.setHex(MINT));
    this.badges.instanceColor.needsUpdate=true;
    this.rear=index;
  }

  update(mode,elapsed,seed,localHeight,remoteHeight,localLast,remoteLast) {
    if (mode!=='rush' && mode!=='signal') return this.hide();
    this.root.visible=true;
    if (this.mode!==mode || this.localHeight!==localHeight || this.remoteHeight!==remoteHeight) {
      this.layout(mode,localHeight,remoteHeight);
    }
    const light=cue(mode,elapsed,seed);
    this.markRival(light && light.id===remoteLast ? this.shells.count+light.index*2+1 : null);
    for(let side=0;side<2;side++) {
      const target=this.targets[side];
      target.visible=Boolean(light);
      if (!light) continue;
      const placement=this.poses[light.index+side*this.shells.count/2];
      target.position.copy(placement.position);
      target.quaternion.copy(placement.quaternion);
      target.scale.copy(placement.scale);
      const scored=light.id===(side?remoteLast:localLast);
      const state=scored?'scored':!light.points?'wait':mode==='rush'?'hit':light.points===3?'go':'late';
      target.material=this.faces[state];
      if (!side) {
        this.timer.visible=!scored && light.points>0;
        if (this.timer.visible) this.timer.geometry.setDrawRange(0,6*Math.ceil(64*light.remaining/WINDOW));
        this.glow.material.color.setHex(scored?MINT:light.points?CYAN:AMBER);
        this.glow.material.opacity=light.points && !scored ? .81+.19*Math.sin(12*elapsed) : .5;
      }
    }
  }

  hide() {
    this.root.visible=false;
  }
}
