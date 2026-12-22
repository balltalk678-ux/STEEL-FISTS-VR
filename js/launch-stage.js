import {makeBatch} from './arena.js';
import {emblem,haloArt,paint,text} from './arena-art.js';

const T=AFRAME.THREE;
const TAU=Math.PI*2, PAD_Z=4.05;
const DARK=0x111e38, STEEL=0x395277, FIRE=0xff5222, ICE=0x34e3ff, WHITE=0xf5fbff;

// A single baked graphic covers both the approach and the launch plate.
function runwayArt() {
  return paint(512,1024,(c,w,h)=>{
    const wash=c.createLinearGradient(0,0,w,0);
    wash.addColorStop(0,'#067aac');
    wash.addColorStop(.12,'#203553');
    wash.addColorStop(.5,'#0d162c');
    wash.addColorStop(.88,'#203553');
    wash.addColorStop(1,'#067aac');
    c.fillStyle=wash;
    c.fillRect(0,0,w,h);
    for(let y=260;y<h;y+=96) {
      c.fillStyle='#061223';
      c.fillRect(0,y,w,4);
      c.fillStyle='#a6c6e962';
      c.fillRect(0,y+4,w,1);
    }
    for(const x of [34,473]) {
      c.fillStyle='#9effff';
      c.fillRect(x,0,5,h);
      c.fillStyle='#49a4fa';
      for(let i=0;i<h;i+=17) c.fillRect(x+(x<256?9:-13),i,9,3);
    }
    // The pad centre maps to world Z = 4.05m.
    c.translate(256,224);
    const fire=c.createRadialGradient(0,0,0,0,0,278);
    fire.addColorStop(0,'#ff7925');
    fire.addColorStop(.48,'#ff4915');
    fire.addColorStop(.53,'#fd290a');
    fire.addColorStop(.54,'#170f23');
    fire.addColorStop(.68,'#7e220e');
    fire.addColorStop(.76,'#ff4e16');
    fire.addColorStop(1,'#ff4b1300');
    c.fillStyle=fire;
    c.fillRect(-278,-278,556,556);
    for(const [radius,width,colour,dash] of [
      [145,4,'#fff3ba',[]],[156,6,'#ff6b12',[]],[169,12,'#ff9830',[3,5]],
      [191,15,'#ffbe59',[55,12]],[208,4,'#ffebc9',[]]
    ]) {
      c.lineWidth=width;
      c.strokeStyle=colour;
      c.setLineDash(dash);
      c.beginPath(); c.arc(0,0,radius,0,TAU); c.stroke();
    }
    function chevron(y,width,colour) {
      c.save();
      c.translate(0,y);
      c.scale(width/100,width/100);
      c.fillStyle=colour;
      c.fill(new Path2D('M-100 20 L0 -22 L100 20 V47 L0 5 L-100 47Z'));
      c.restore();
    }
    for(const y of [286,385,484,583,682,781]) {
      chevron(y,119,'#ff642e');
      chevron(y,99,'#fff4de');
    }
    chevron(-98,68,'#fffad8');
    chevron(-67,85,'#fffad8');
    text(c,'LAUNCH',0,4,83,'#351025',252);
    text(c,'LAUNCH',0,-1,83,'#fff8df',252);
    chevron(80,78,'#fffad8');
    chevron(101,51,'#fffad8');
  });
}

function bannerArt() {
  return paint(256,640,(c,w,h)=>{
    const wash=c.createLinearGradient(0,0,w,h);
    wash.addColorStop(0,'#116fd4');
    wash.addColorStop(.36,'#081539');
    wash.addColorStop(.66,'#0d0c20');
    wash.addColorStop(1,'#ff4313');
    c.fillStyle=wash;
    c.fillRect(0,0,w,h);
    for(let k=0;k<2;k++) {
      c.save();
      if(k) { c.translate(w,h);c.rotate(Math.PI); }
      c.transform(1,0,-.4,1,0,0);
      for(let i=0;i<12;i++) {
        c.fillStyle=i%3?'#ffffff22':'#ffffff88';
        c.fillRect(i*29,0,15,98-i*6);
      }
      c.restore();
    }
    emblem(c,128,147,119,'#e3faff');
    text(c,'STEEL FISTS',128,222,29,'#75dcff',196);
    text(c,'MAIN',130,299,103,'#ffffff',204);
    text(c,'EVENT',128,405,103,'#ff661f',207);
    text(c,'THE STEEL DOME',128,489,26,'#ffffff',208);
    c.fillStyle='#00122a42';
    for(let i=0;i<h;i+=4) c.fillRect(0,i,w,1);
  });
}

function buildRunway(parent,glow) {
  const boxes=makeBatch(new T.BoxGeometry(),new T.MeshStandardMaterial({
    roughness:.45,metalness:.37
  }));
  const lights=makeBatch(new T.BoxGeometry(),new T.MeshBasicMaterial());
  const glare=makeBatch(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false
  }));
  const signs=makeBatch(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:bannerArt()}));
  const deck=new T.Mesh(new T.PlaneGeometry(2.8,5.95),new T.MeshBasicMaterial({map:runwayArt()}));
  deck.rotation.x=-Math.PI/2;
  deck.position.set(0,.003,5.725);
  parent.add(deck);
  boxes.add(0,-.42,5.55,5.2,.49,6.3,DARK);
  boxes.add(0,-.12,5.725,2.84,.24,5.95,STEEL);
  // The runway can be seen over either shoulder in VR, even at the apex.
  boxes.add(0,3.63,8.67,6.16,1.34,.15,DARK);
  lights.add(0,3.05,8.58,5.52,.085,.03,ICE);

  for(const s of [-1,1]) {
    boxes.add(s*2.39,1.23,8.67,1.26,3.65,.15,DARK);
    lights.add(s*1.82,1.48,8.58,.08,2.96,.03,s<0?ICE:FIRE);
    // Close the exposed sloping ends of the lower seating bowl. The steps
    // follow the edges of the cut in the 64-segment crowd cylinder.
    const angleToTier=3*TAU/64;
    for(let k=0;k<12;k++) {
      const r=6.1+(k+.5)*4.3/12;
      const z=r*Math.cos(angleToTier)-.94;
      const x=s*r*Math.sin(angleToTier);
      const h=.56+k*.316;
      boxes.add(x,h/2-.34,z,.33,h+.68,.37,DARK,s*angleToTier);
      lights.add(x-s*.166,h-.14,z+.05,.012,.071,.324,k%4===0?FIRE:ICE,s*angleToTier);
    }
    boxes.add(s*1.9,-.04,4.44,.48,1.16,1.27,DARK);
    lights.add(s*1.66,.45,4.44,.025,.05,1.27,ICE);
    boxes.add(s*2.47,-.235,6.71,1.42,.46,4,DARK);
    const x=s*1.37;
    boxes.add(x,.26,5.95,.15,.67,5.5,DARK);
    boxes.add(x,.62,5.95,.19,.075,5.5,STEEL);
    lights.add(x,.662,5.95,.113,.012,5.5,ICE);
    lights.add(x-s*.08,.14,5.95,.012,.045,5.5,ICE);
    for(let i=0;i<7;i++) {
      const z=8.29-i*.78;
      boxes.add(x,.32,z,.23,.73,.083,STEEL);
      for(let j=0;j<4;j++) {
        lights.add(x-s*.081,.39,z-.2-j*.119,.013,.226,.062,i<4?ICE:FIRE,0,.38);
      }
    }
    // Banks of hot and cold runway lights, with braced end caps.
    for(const z of [6.64,5.13,3.5]) {
      const tint=z>5.5?ICE:FIRE;
      boxes.add(x,.48,z,.34,1.04,.32,DARK);
      boxes.add(x,1,z,.38,.08,.37,STEEL);
      lights.add(x,1.065,z,.29,.05,.27,tint);
      glare.add(x,1.073,z+.15,1.12,.61,1,tint,-s*.41);
      for(let k=0;k<3;k++) lights.add(x,.76+k*.067,z+.165,.21,.033,.02,WHITE);
    }

    const angle=-s*.54, bx=s*3.21;
    boxes.add(bx,2.19,3.01,1.88,4.78,.27,DARK,angle);
    signs.add(bx-s*.074,2.19,3.136,1.68,4.43,1,WHITE,angle);
    for(const side of [-1,1]) {
      lights.add(bx+side*.765-s*.077,2.19,3.14+side*s*.46,.047,4.48,.05,
        s===side?ICE:FIRE,angle);
    }
    for(let i=-2;i<=2;i++) {
      lights.add(bx+i*.278-s*.088,4.5,3.162+i*s*.166,.275,.092,.04,WHITE,angle);
    }
    glare.add(bx-s*.11,4.5,3.20,4.8,.34,1,0xb5e9ff,angle);
    glare.add(bx-s*.11,4.5,3.20,3.7,2.1,1,0x5a9dff,angle);
  }
  boxes.build(parent);
  signs.build(parent);
  lights.build(parent);
  glare.build(parent);
}

// Use one additive particle batch for the paired fountains. Their trajectories
// are analytic, so a rematch needs no new particle objects or timers.
function fountains(parent,glow) {
  const sources=[[-1.69,5.85],[1.69,5.85],[-1.68,3.57],[1.68,3.57],[-2.74,-4.39],[2.74,-4.39]];
  const perSource=48;
  const sparks=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false
  }),sources.length*perSource);
  for(let i=0;i<sparks.count;i++) sparks.setColorAt(i,new T.Color(i%4===0?FIRE:i%3?0xffbc50:WHITE));
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.frustumCulled=false;
  parent.add(sparks);
  const pose=new T.Object3D();
  return (time,phase,flight,impact)=>{
    sparks.visible=phase!=='tunnel';
    if(!sparks.visible) return;
    let index=0;
    for(const [x,z] of sources) {
      const rear=z<0, handoff=phase==='launch', landing=phase==='landing';
      if(!rear && (landing || flight>.55)) continue;
      const energy=landing ? Math.max(0,1-impact) :
        handoff ? (rear ? .48+flight*.52 : 1-flight) : .68+.2*Math.sin(time*4+z);
      if(energy<=0) continue;
      const height=(rear?4.9:3.65)*energy;
      pose.rotation.set(0,0,0);
      for(let j=0;j<perSource;j++) {
        const t=(time*1.34+j*.618+z+5)%1;
        const fan=Math.sin(j*13.77+z);
        const rise=height*(.86+.14*Math.sin(j*7.67));
        pose.position.set(x+t*fan*rise*.27,.03+rise*(2.6*t-1.66*t*t),
          z+t*.32*Math.cos(j*7));
        pose.rotation.z=-fan*t*.71;
        const width=(1-t)*.132+.032;
        pose.scale.set(width,width*(1.3+3.8*(1-t)),1);
        if(j===0) {
          pose.position.set(x,.14,z);
          pose.scale.set(1.32,1.83,1);
        }
        pose.updateMatrix();
        sparks.setMatrixAt(index++,pose.matrix);
      }
    }
    sparks.count=index;
    sparks.instanceMatrix.needsUpdate=true;
  };
}

function floorRing(parent,inner,outer,colour) {
  const ring=new T.Mesh(new T.RingGeometry(inner,outer,72),new T.MeshBasicMaterial({
    color:colour,transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }));
  ring.rotation.x=-Math.PI/2;
  ring.position.y=.012;
  parent.add(ring);
  return ring;
}

export function buildStage(parent) {
  const glow=haloArt();
  buildRunway(parent,glow);
  const sparks=fountains(parent,glow);
  const pulse=floorRing(parent,.96,1,0xffcc53);
  pulse.position.z=PAD_Z;
  const shock=floorRing(parent,.936,1,0xffb955);
  const map=paint(256,224,(c,w,h)=>{
    c.fillStyle='#10162c';
    c.fillRect(0,0,w,h);
    emblem(c,128,87,150,'#ff5824');
    text(c,'THE STEEL DOME',128,177,30,'#eaf5ff',200);
    c.fillStyle='#03061b66';
    for(let y=0;y<h;y+=5) c.fillRect(0,y,w,1);
    c.fillStyle='#4bdfff';
    c.fillRect(0,h-5,w,5);
  });
  const shutter=new T.Mesh(new T.PlaneGeometry(3.56,3.14),new T.MeshBasicMaterial({map}));
  shutter.rotation.y=Math.PI;
  parent.add(shutter);
  let lastTime=0,impactAt=0;
  return {
    land() { impactAt=lastTime; },
    closeGate(amount) {
      shutter.visible=amount>0;
      map.repeat.y=amount;
      shutter.scale.y=amount;
      shutter.position.set(0,3.06-1.57*amount,8.63);
    },
    update(time,phase,flight=0) {
      lastTime=time;
      const impact=time-impactAt;
      const wave=(time*1.52)%1;
      pulse.scale.setScalar(.81+.42*wave);
      pulse.material.opacity=1-wave*wave;
      shock.visible=phase==='landing' && impact<.62;
      if(shock.visible) {
        shock.scale.setScalar(.38+6.5*impact);
        shock.material.opacity=1-(impact/.62)**3;
      }
      sparks(time,phase,flight,impact);
    }
  };
}
