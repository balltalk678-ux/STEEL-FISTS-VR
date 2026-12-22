import {crowdArt,eventArt,haloArt,matArt,reflectionArt} from './arena-art.js';

const T=AFRAME.THREE;
const TAU=Math.PI*2;
const CENTRE_Z=-.94;
const ICE=0x38dfff, FIRE=0xff532c;
const STEEL=0x456081, INK=0x101830;

function basic(options={}) {
  return new T.MeshBasicMaterial(options);
}

function mesh(parent,geometry,material,x=0,y=0,z=0) {
  const surface=new T.Mesh(geometry,material);
  surface.position.set(x,y,z);
  parent.add(surface);
  return surface;
}

// Group the repeated hardware by geometry and material. Instance colours
// provide variation without extra lights, materials or per-frame updates.
export function makeBatch(geometry,material) {
  const instances=[];
  const pose=new T.Object3D();
  return {
    add(x,y,z,w,h,d,color,yaw=0,tilt=0,bank=0,gate=false) {
      pose.position.set(x,y,z);
      pose.scale.set(w,h,d);
      pose.rotation.set(tilt,yaw,bank,'YXZ');
      pose.updateMatrix();
      instances.push({matrix:pose.matrix.clone(),color:new T.Color(color),gate});
    },
    build(parent) {
      const batch=new T.InstancedMesh(geometry,material,instances.length);
      // Put the removable ringside barricades last, so opening the gate
      // changes only the instance count and never adds a draw call.
      instances.sort((a,b)=>Number(a.gate)-Number(b.gate));
      instances.forEach(({matrix,color},index)=>{
        batch.setMatrixAt(index,matrix);
        batch.setColorAt(index,color);
      });
      parent.add(batch);
      batch.userData.gateCount=instances.filter(item=>item.gate).length;
      return batch;
    }
  };
}

function buildRing(parent,boxes,tubes,leds) {
  boxes.add(0,-.78,0,48,.24,48,INK);
  boxes.add(0,-.32,0,6.56,.615,6.56,INK);
  const mat=mesh(parent,new T.PlaneGeometry(6.4,6.4),basic({map:matArt()}));
  mat.rotation.x=-Math.PI/2;
  for(let side=0;side<4;side++) {
    const yaw=side*TAU/4;
    const dx=Math.sin(yaw), dz=Math.cos(yaw);
    const accent=side%2?ICE:FIRE;
    const cornerX=(dx+dz)*3.05, cornerZ=(dz-dx)*3.05;
    const diagonal=yaw+Math.PI/4;
    boxes.add(dx*3.23,-.09,dz*3.23,6.48,.18,.12,STEEL,yaw);
    leds.add(dx*3.24,.003,dz*3.24,6.38,.009,.048,accent,yaw);
    tubes.add(cornerX,.84,cornerZ,.125,1.72,.125,STEEL);
    tubes.add(cornerX,1.67,cornerZ,.15,.12,.15,INK);
    leds.add(cornerX,1.716,cornerZ,.2,.022,.2,accent,diagonal);
    const px=cornerX*.958, pz=cornerZ*.958;
    boxes.add(px,.92,pz,.42,1.42,.32,INK,diagonal);
    boxes.add(px*.982,.96,pz*.982,.405,1.31,.245,accent,diagonal);
    boxes.add(px*.955,.94,pz*.955,.265,1.24,.096,INK,diagonal);
    for(let k=0;k<3;k++) {
      leds.add(px*.942,1.22-k*.093,pz*.942,.17,.042,.015,accent,diagonal,0,.26);
    }
    for(const [i,color] of [0xf44731,0xc1d3e7,0x189cf1,0xf8fcff].entries()) {
      const y=.47+i*.294;
      tubes.add(dx*3.05,y,dz*3.05,.024,6,.024,color,yaw,0,Math.PI/2);
      for(const sign of [-1,1]) {
        const at=sign*2.61;
        const turnbuckle=side%2 === (sign===1?0:1) ? FIRE : ICE;
        tubes.add(dx*3.05+dz*at,y,dz*3.05-dx*at,.054,.51,.054,INK,yaw,0,Math.PI/2);
        tubes.add(dx*3.05+dz*at,y,dz*3.05-dx*at,.056,.285,.056,turnbuckle,yaw,0,Math.PI/2);
        const fx=dx*3.05+dz*sign*1.56, fz=dz*3.05-dx*sign*1.56;
        tubes.add(fx,y,fz,.032,.16,.032,INK,yaw,0,Math.PI/2);
        if(i===0) boxes.add(fx,.91,fz,.067,.93,.028,INK,yaw);
        if(i===3) leds.add(fx,1.17,fz,.074,.084,.036,0xddeaff,yaw);
      }
    }
  }
}

function tier(parent,base,top,y,height,material,repeat=1) {
  const geometry=new T.CylinderGeometry(top,base,height,64,1,true);
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,(1-uv.getX(i))*repeat);
  material.side=T.BackSide;
  return mesh(parent,geometry,material,0,y+height/2,0);
}

function buildStands(parent,boxes,leds,halo) {
  const fans=crowdArt();
  fans.wrapS=T.RepeatWrapping;
  const ribbon=eventArt();
  ribbon.wrapS=T.RepeatWrapping;
  const crowd=basic({map:fans});
  const scoreStrip=basic({map:ribbon});
  const concrete=basic({color:0x090e23});
  const rail=basic({color:0x5583ff});
  const flashMap=haloArt();
  const boards=makeBatch(new T.PlaneGeometry(1,1),basic({map:eventArt(true)}));

  const gate=[
    tier(parent,5.2,5.2,-.68,1.18,concrete),
    tier(parent,5.19,5.19,.43,.037,rail),
    tier(parent,6.1,10.4,.25,3.78,crowd,3)
  ];
  tier(parent,10.3,10.3,3.93,1.16,concrete);
  const ribbonMesh=tier(parent,10.24,10.24,4.1,.8,scoreStrip,8);
  tier(parent,10.2,10.2,5,.048,rail);
  tier(parent,10.4,16.7,5.04,4.1,crowd,4);
  tier(parent,16.55,16.55,9.11,1.04,concrete);
  tier(parent,16.51,16.51,9.28,.68,scoreStrip,14);
  tier(parent,16.8,22,10.12,3.7,crowd,6);
  tier(parent,22,20,13.76,3.1,concrete);

  for(let i=0;i<32;i++) {
    const a=i*TAU/32;
    const dx=Math.sin(a), dz=Math.cos(a);
    const accent=i%4===0?FIRE:0x4295ff;
    boxes.add(dx*14.6,10.44,dz*14.6,.52,5.8,.72,INK,a,-.15);
    leds.add(dx*13.87,10.87,dz*13.87,.12,4.95,.09,accent,a,-.15);
    if(i%4===2) {
      boxes.add(dx*10.1,7.28,dz*10.1,6.02,2.61,.47,INK,a,.16);
      boards.add(dx*9.81,7.26,dz*9.81,5.72,2.22,1,0xffffff,a+Math.PI,-.16);
    }
    if(i%2===1) {
      const removable=i===1 || i===31;
      boxes.add(dx*5.13,.02,dz*5.13,1.42,.94,.21,INK,a,0,0,removable);
      leds.add(dx*4.99,.13,dz*4.99,1.21,.057,.01,accent,a,0,0,removable);
      halo.add(dx*4.94,.14,dz*4.94,2.3,.87,1,accent,a+Math.PI,0,0,removable);
    }
  }
  boards.build(parent);

  // One batch of soft camera flashes, with a second set offset in time.
  const flashes=[0,1].map(group=>{
    const sprites=makeBatch(new T.PlaneGeometry(1,1),basic({
      map:flashMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    for(let i=0;i<96;i++) {
      const angle=(i*2+group)*2.39996;
      const high=i%3===0;
      const phase=(.5+.5*Math.sin(i*37.76+group*125));
      const radius=high?10.2+phase*6.22:5.84+phase*4.26;
      const y=high?5.15+phase*3.94:.58+phase*3.36;
      const size=.17+.2*(i%5);
      sprites.add(Math.sin(angle)*radius,y,Math.cos(angle)*radius,size,size,1,0xbedfff,angle+Math.PI);
    }
    return sprites.build(parent);
  });
  function animate(time) {
    ribbonMesh.rotation.y=.016*time;
    flashes[0].material.opacity=.08+.82*Math.pow(Math.sin(time*2.1),16);
    flashes[1].material.opacity=.12+.72*Math.pow(Math.cos(time*1.46),22);
  }
  return {gate,animate};
}

function buildRoof(parent,boxes,leds,halo) {
  const crown=mesh(parent,new T.CircleGeometry(23,48),basic({color:0x090e23}),0,15.7,0);
  crown.rotation.x=Math.PI/2;
  const arches=makeBatch(new T.TorusGeometry(1,.006,4,48),basic());
  const rims=makeBatch(new T.TorusGeometry(1,.003,3,48),basic());
  for(const r of [5,5.62,9.3,13.3]) {
    const y=r*.44+5.2;
    for(const offset of [-.24,.24]) {
      arches.add(0,y+offset,0,r,r,r,0x2b3a63,0,Math.PI/2);
    }
    rims.add(0,y-.33,0,r,r,r,r===5?0xb6faff:0x428bfa,0,Math.PI/2);
  }
  arches.build(parent);
  rims.build(parent);
  for(let i=0;i<24;i++) {
    const a=(i+.5)*TAU/24;
    const dx=Math.sin(a), dz=Math.cos(a);
    boxes.add(dx*9.1,9.21,dz*9.1,.27,.32,14.9,INK,a,-.415);
    if(i%2===0) {
      boxes.add(dx*5.4,11.32,dz*5.4,.09,8.15,.09,STEEL,a);
      leds.add(dx*5.4,8.77,dz*5.4,.11,1.56,.11,0x5389ff,a);
    }
    // Angled floodlight banks with shared additive glare cards.
    const r=i%2 ? 8.45:6.5;
    const y=i%2 ? 5.18:6.48;
    const color=i%6===1?0xffad90:i%2?0x85ceff:0xeafaff;
    boxes.add(dx*r,y,dz*r,1.71,.67,.29,INK,a,.46);
    for(let k=-2;k<=2;k++) {
      for(const h of [-1,1]) {
        const t=k*.308, depth=r-.21+h*.06;
        leds.add(dx*depth+dz*t,y-.105+h*.126,dz*depth-dx*t,.254,.203,.04,color,a,.46);
      }
    }
    halo.add(dx*(r-.38),y-.16,dz*(r-.38),6.8,3.8,1,color,a+Math.PI,-.46);
    halo.add(dx*(r-.4),y-.16,dz*(r-.4),7.8,.36,1,color,a+Math.PI,-.46);
  }
}

function beams(parent) {
  // Soft, tapered stage light shafts. One transparent batch behind the ropes.
  const positions=[],uv=[],colors=[],indices=[];
  const color=new T.Color();
  for(let i=0;i<12;i++) {
    const a=(i+.75)*TAU/12;
    color.setHex(i%3===0?0xff8044:0x599fff);
    const dx=Math.sin(a),dz=Math.cos(a);
    const first=positions.length/3;
    for(const row of [0,1]) {
      const radius=row ? 8:5;
      const shift=row ? 0:(i%2?-3:3);
      for(const side of [-1,1]) {
        const x=shift+side*(row?.13:.91);
        positions.push(radius*dx+x*dz,row?5.12:.16,radius*dz-x*dx);
        colors.push(color.r,color.g,color.b);
        uv.push((side+1)/2,row);
      }
    }
    indices.push(first,first+2,first+1,first+1,first+2,first+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const canvas=document.createElement('canvas');
  canvas.width=64; canvas.height=64;
  const c=canvas.getContext('2d');
  const gradient=c.createLinearGradient(0,0,64,0);
  gradient.addColorStop(0,'#ffffff00');
  gradient.addColorStop(.25,'#ffffff88');
  gradient.addColorStop(.5,'#ffffffff');
  gradient.addColorStop(.75,'#ffffff88');
  gradient.addColorStop(1,'#ffffff00');
  c.fillStyle=gradient;
  c.fillRect(0,0,64,64);
  c.globalCompositeOperation='destination-in';
  const fade=c.createLinearGradient(0,0,0,64);
  fade.addColorStop(0,'#ffffff');
  fade.addColorStop(1,'#ffffff00');
  c.fillStyle=fade;
  c.fillRect(0,0,64,64);
  return mesh(parent,geometry,basic({map:new T.CanvasTexture(canvas),vertexColors:true,
    transparent:true,opacity:.66,depthWrite:false,blending:T.AdditiveBlending}));
}

export function buildArena(scene) {
  const arena=new T.Group();
  arena.position.z=CENTRE_Z;
  scene.add(arena);
  const box=new T.BoxGeometry(1,1,1);
  const painted=new T.MeshStandardMaterial({roughness:.57,metalness:.18});
  const boxes=makeBatch(box,painted);
  const tubes=makeBatch(new T.CylinderGeometry(1,1,1,10),painted);
  const leds=makeBatch(box,basic());
  const glow=haloArt();
  const halos=makeBatch(new T.PlaneGeometry(1,1),basic({
    map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  buildRing(arena,boxes,tubes,leds);
  const stands=buildStands(arena,boxes,leds,halos);
  buildRoof(arena,boxes,leds,halos);
  const sweep=beams(arena);
  const hardware=[boxes,tubes,leds,halos].map(batch=>batch.build(arena));

  // One low-resolution environment and two shadowless lights provide
  // specular highlights on moving armor at any angle around the ring.
  scene.environment=reflectionArt();
  scene.environmentIntensity=.82;
  scene.add(new T.HemisphereLight(0xe4edff,0x7981a2,2.25));
  const key=new T.DirectionalLight(0xffebe0,3.45);
  key.position.set(-3,5,5);
  scene.add(key);
  const rim=new T.DirectionalLight(0x66bbff,4.75);
  rim.position.set(4,4,-6);
  scene.add(rim);
  const shadow=mesh(scene,new T.PlaneGeometry(2.05,1.7),basic({
    color:0x010315,map:glow,opacity:.99,transparent:true,depthWrite:false
  }),0,.009,0);
  shadow.rotation.x=-Math.PI/2;
  return {
    shadow,
    bowl:arena,
    openEntrance(open) {
      // The open-ended tiers start and end at +Z, six indices per segment.
      stands.gate.forEach(({geometry},i)=>{
        const cut=open ? (i===2 ? 3 : 4)*6 : 0;
        geometry.setDrawRange(cut,geometry.index.count-2*cut);
      });
      for(const batch of hardware) {
        batch.count=batch.instanceMatrix.count-(open ? batch.userData.gateCount : 0);
      }
    },
    update(time) {
      stands.animate(time);
      sweep.rotation.y=.065*Math.sin(time*.45);
    }
  };
}
