import {haloArt} from './arena-art.js';

const T=AFRAME.THREE;
const TAU=2*Math.PI;
const NAVY=0x18233d, INK=0x0a1220, SILVER=0xb6c8d9, ICE=0x39dafa, FIRE=0xff5121;
const skin=[0xb97250,0xf2b38c,0x8d4c35,0xe69662,0x673822,0xf5c299,0xc8805a,0x955b3c];
const hair=[0x18131c,0x613623,0x150e1a,0x1d1924,0x181220,0xb46636,0x361c1c,0x18131c];

// Wrap each face around a shaped head. Clothing patches and the solid
// white swatch for vertex-coloured parts share the same small atlas.
function crewArt() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.fillStyle='white';
  c.fillRect(0,0,1024,1024);
  const oval=(x,y,w,h,fill)=>{
    c.fillStyle=fill;
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,TAU);
    c.fill();
  };
  for(let i=0;i<skin.length;i++) {
    c.save();
    c.translate(256+512*(i%2),192*Math.floor(i/2));
    c.fillStyle='#'+skin[i].toString(16);
    c.fillRect(-256,0,512,192);
    const dark='#20131c';
    const shade=i===2 || i===6;
    const smile=i===0 || i===1 || i===5;
    const beard=i===4 || i===6;
    c.fillStyle='#130b20';
    c.globalAlpha=.6;
    c.fill(new Path2D('M-256 192V0H256V192H115L96 46Q0 27-96 46L-115 192Z'));
    if (beard) c.fill(new Path2D('M-180 190V88L-99 98Q-90 125-46 131Q0 116 46 131Q90 125 99 98L180 88V192Z'));
    c.globalAlpha=1;
    for(const d of [-1,1]) {
      c.save();
      c.scale(d,1);
      if(shade) {
        c.fillStyle='#0a1428';
        c.fill(new Path2D('M0 86H125V94H82L72 107L25 110L10 93H0Z'));
        c.fillStyle='#45739a';
        c.fill(new Path2D('M22 89H62L44 105H34Z'));
        c.fillStyle='#8cffff';
        c.fillRect(13,85,66,3);
      } else {
        c.fillStyle=dark;
        c.fill(new Path2D('M11 84L20 75L53 68L71 79L49 75Z'));
        c.fillStyle='#ffeade';
        c.fill(new Path2D('M18 96Q39 78 61 91Q47 107 18 96'));
        oval(36,93,10,8,dark);
        oval(33,90,2.6,2.3,'white');
        c.strokeStyle=dark;
        c.lineWidth=4;
        c.stroke(new Path2D('M17 96Q33 80 63 89'));
      }
      c.restore();
    }
    oval(0,118,11,3,'#581e244f');
    c.fillStyle='#451822';
    if(smile) {
      c.fill(new Path2D('M-35 132Q0 140 35 132Q6 164-35 132'));
      c.fillStyle='#fff6ec';
      c.fill(new Path2D('M-28 134Q0 140 28 134Q7 149-28 134'));
    } else {
      c.fill(new Path2D('M-25 140Q-8 132 28 137L14 140Z'));
    }
    c.restore();
  }
  const labels=[['SECURITY','#facc59'],['STAFF','#74faff'],['MEDIA','#f0faff'],['LIVE','#ff5327']];
  labels.forEach(([word,colour],i)=>{
    c.save();
    c.translate(128+i*256,825);
    c.fillStyle=i===3?'#d72316':'#0a1329';
    c.fillRect(-128,-57,256,114);
    c.fillStyle=colour;
    c.fillRect(-120,-49,240,7);
    c.fillRect(-120,42,240,7);
    c.fillStyle='white';
    c.font='bold 56px sans-serif';
    c.textAlign='center';
    c.fillText(word,0,19,224);
    c.restore();
  });
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

// Horizontal rings in centimetres. UV seams run down the back.
function profile(rows,sides=8) {
  const xyz=[],uv=[],indices=[];
  rows.forEach(([y,rx,rz,z=0],j)=>{
    for(let i=0;i<=sides;i++) {
      const a=(i/sides-.5)*TAU;
      xyz.push(rx*Math.sin(a),y,z+rz*Math.cos(a));
      uv.push(i/sides,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]));
      if(!j || !i) continue;
      const n=j*(sides+1)+i;
      indices.push(n-sides-2,n-sides-1,n,n-sides-2,n,n-1);
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Each vertex follows exactly one rigid joint. Merge the whole press line
// into a single mesh so a gesture updates bones, never vertex buffers.
function cast() {
  const bones=[],positions=[],normals=[],colors=[],uv=[],joints=[],weights=[],indices=[];
  const m=new T.Matrix4(), normal=new T.Matrix3(), v=new T.Vector3(), q=new T.Quaternion();
  const scale=new T.Vector3(),color=new T.Color();
  function joint(parent,x=0,y=0,z=0,yaw=0,size=1) {
    const bone=new T.Bone();
    bone.position.set(x,y,z);
    bone.rotation.y=yaw;
    bone.scale.setScalar(size);
    bone.userData.index=bones.length;
    bones.push(bone);
    if(parent) parent.add(bone);
    bone.updateMatrixWorld(true);
    return bone;
  }
  const root=joint(null);
  function part(bone,geo,tint,x,y,z,w=1,h=1,d=1,rotation,tile) {
    const base=positions.length/3;
    if(rotation?.isQuaternion) q.copy(rotation);
    else if(rotation) q.setFromEuler(new T.Euler(...rotation));
    else q.identity();
    m.compose(v.set(x,y,z),q,scale.set(w,h,d)).premultiply(bone.matrixWorld);
    normal.getNormalMatrix(m);
    color.setHex(tint);
    const a=geo.attributes;
    for(let i=0;i<a.position.count;i++) {
      v.fromBufferAttribute(a.position,i).applyMatrix4(m);
      positions.push(v.x,v.y,v.z);
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal);
      normals.push(v.x,v.y,v.z);
      colors.push(color.r,color.g,color.b);
      if(tile) {
        const [u,v0,width,height]=tile;
        uv.push((u+width*a.uv.getX(i))/1024,1-(v0+height*(1-a.uv.getY(i)))/1024);
      } else uv.push(.5,.06);
      joints.push(bone.userData.index,0,0,0);
      weights.push(1,0,0,0);
    }
    const ids=geo.index?.array;
    if(ids) for(const id of ids) indices.push(base+id);
    else for(let i=0;i<a.position.count;i++) indices.push(base+i);
  }
  function finish(parent) {
    const g=new T.BufferGeometry();
    g.setIndex(indices);
    for(const [key,values,size] of [['position',positions,3],['normal',normals,3],
      ['color',colors,3],['uv',uv,2],['skinWeight',weights,4]]) {
      g.setAttribute(key,new T.Float32BufferAttribute(values,size));
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    const material=new T.MeshLambertMaterial({map:crewArt(),vertexColors:true});
    const people=new T.SkinnedMesh(g,material);
    people.name='Steel Dome • ringside crew';
    people.add(root);
    people.bind(new T.Skeleton(bones));
    g.computeBoundingSphere();
    people.boundingSphere=g.boundingSphere.clone();
    people.boundingSphere.radius+=.3;
    parent.add(people);
  }
  return {root,joint,part,finish};
}

export function buildCrew(parent) {
  const {root,joint,part,finish}=cast();
  const cube=new T.BoxGeometry(),panel=new T.PlaneGeometry();
  const round=new T.IcosahedronGeometry(1,0);
  const drum=new T.CylinderGeometry(1,1,1,10);
  const tube=new T.CylinderGeometry(1,.82,1,7);
  const skull=profile([[-15,0,0,4],[-13,6,7,3],[-6,10.5,11,1],
    [4,11.2,12],[11,10,10],[15,0,0]],12);
  const jacket=profile([[-5,16,10],[12,16,11],[34,22,13],[49,24,12],[55,16,9],[57,6,7]]);
  const hairline=profile([[6,11.7,12.8],[13,12,12],[17,7,9],[18,0,0]]);
  const Y=new T.Vector3(0,1,0);
  const animations=[],cameras=[];
  const box=(b,c,...p)=>part(b,cube,c,...p);
  const ball=(b,c,...p)=>part(b,round,c,...p);
  const badge=(b,i,x,y,z,w,h,tilt=0)=>part(b,panel,0xffffff,x,y,z,w,h,1,[tilt,0,0],[256*i+5,774,246,102]);
  function segment(b,c,a,end,r) {
    const delta=new T.Vector3(...a).sub(new T.Vector3(...end));
    const len=delta.length();
    const rot=new T.Quaternion().setFromUnitVectors(Y,delta.normalize());
    part(b,tube,c,(a[0]+end[0])/2,(a[1]+end[1])/2,(a[2]+end[2])/2,r,len+3,r,rot);
  }
  function person(role,side,index,face,x,z,scale) {
    const guard=role==='guard',cam=role==='cam',staff=role==='staff';
    const presenter=role==='host',press=role==='press' || presenter;
    const phase=index*2.53+side;
    const tint=guard?0xffc342:staff?ICE:cam?FIRE:0xffffff;
    const outfit=guard?0x131e36:staff?0x1451a9:cam?0x353a52:
      presenter?(side<0?0xd72f32:0xf0642c):0x253067;
    const yaw=-side*(1.01+.16*Math.sin(phase));
    const base=joint(root,x*side,0,z,yaw,scale*.01);
    const body=joint(base,0,91,0);
    const head=joint(body,0,74,0);
    const tone=skin[face],locks=hair[face];

    // A planted stance with staggered feet and tapered limbs.
    for(const sign of [-1,1]) {
      const knee=[sign*13,51,4+sign*5];
      segment(base,NAVY,[sign*10,93,0],knee,10);
      segment(base,0x131b30,knee,[sign*16,7,sign*9],8);
      box(base,INK,sign*16,5,sign*9+6,14,10,30,[0,sign*.13,0]);
      box(base,0x557599,sign*16,2,sign*9+6,14,2,31,[0,sign*.13,0]);
    }
    box(base,INK,0,90,0,34,11,20);
    box(body,SILVER,0,3,11,9,5,1);
    part(body,jacket,outfit,0,0,0,guard?1.13:1,1,1);
    part(body,tube,tone,0,59,0,6.7,17,6.7);
    part(head,skull,0xffffff,0,0,0,1,1,1,null,[512*(face%2)+5,192*Math.floor(face/2)+3,502,186]);
    ball(head,tone,0,-2,11.8,1.8,3,2.3);
    part(head,hairline,locks,0,0,0);
    for(const sign of [-1,1]) ball(head,tone,11*sign,-1,-1,2.5,4.3,3);
    if(cam || staff) {
      part(head,drum,outfit,0,12,0,12.8,9,12.8);
      box(head,INK,0,8,11,21,1.7,16,[-.04,0,0]);
      box(head,tint,0,12,12.4,8,2.2,1);
    } else if(presenter || face===5) {
      ball(head,locks,0,3,-8,14,18,10);
      ball(head,locks,0,14,-14,10,10,9);
      ball(head,locks,-3,11,10,11,6,6,[0,0,.3]);
    } else {
      ball(head,locks,-2,12,5,13,7,10,[0,0,.19]);
    }
    if(!press) {
      const ear=side*12;
      box(head,INK,ear,0,-1,5,11,8);
      box(head,tint,ear+side*2.6,0,-1,1,5,3);
      segment(head,INK,[ear,-3,0],[side*5,-7,13],.65);
    }
    if(guard || staff) {
      for(const sign of [-1,1]) {
        box(body,tint,sign*15,35,9,4,36,3,[0,0,-sign*.09]);
        box(body,INK,sign*11,13,10,10,11,4);
      }
      badge(body,guard?0:1,0,39,13.1,23,9,-.07);
      box(body,tint,0,24,13,34,3,1);
    } else {
      // Shirt front, lapels and credentials.
      box(body,press?0xe6e8ea:INK,0,38,11.2,11,30,4);
      for(const sign of [-1,1]) {
        box(body,press?NAVY:FIRE,sign*7,39,13,3,29,2,[0,0,-sign*.29]);
      }
      badge(body,2,0,22,13.6,14,6,.10);
    }

    // Local arm poses rotate together about the shoulder. Camera rigs
    // and handheld microphones follow the same joints as the hands.
    const arms=[];
    for(const sign of [-1,1]) {
      const shoulder=joint(body,sign*(guard?25:22),47,0);
      const lead=sign===side;
      let elbow=[sign*5,-28,3],wrist=[sign*3,-51,14];
      if(cam) {
        elbow=[sign*6,-19,13];
        wrist=lead?[-sign*4,4,25]:[-sign*31,9,38];
      } else if(press && lead) {
        elbow=[sign*3,-23,12];
        wrist=[-sign*14,-4,30];
      } else if(staff && !lead) {
        elbow=[sign*20,-3,12];
        wrist=[sign*37,13,18];
      } else if((guard || staff) && lead) {
        elbow=[sign*20,-12,5];
        wrist=[-sign*9,18,1];
      } else if(press) {
        elbow=[sign*7,-22,11];
        wrist=[sign*8,0,31];
      }
      segment(shoulder,outfit,[0,0,0],elbow,guard?10:8.3);
      ball(shoulder,outfit,0,0,0,10,10,10);
      // End the sleeve short of the palm, leaving an exposed wrist.
      const cuff=wrist.map((n,i)=>n+(elbow[i]-n)*.27);
      segment(shoulder,guard?tone:outfit,elbow,cuff,7.2);
      segment(shoulder,tone,cuff,wrist,4.5);
      const [wx,wy,wz]=wrist;
      ball(shoulder,tone,wx,wy,wz,6,7,6.2);
      ball(shoulder,tone,wx-sign*4.4,wy+1,wz+1,2.7,4.5,3);
      if(staff && !lead) {
        box(shoulder,tone,wx+sign*4,wy+4,wz,11,3,3,[0,0,sign*.35]);
      } else if(press && lead) {
        part(shoulder,tube,INK,wx,wy+3,wz,2,24,2);
        box(shoulder,0x991b21,wx,wy+10,wz,11,6,9);
        badge(shoulder,3,wx,wy+10,wz+4.6,11,5);
        ball(shoulder,INK,wx,wy+18,wz,6.7,7,6.7);
      }
      arms.push(shoulder);
    }
    if(cam) {
      const x=side*15;
      box(body,NAVY,x,59,29,13,4,25);
      box(body,INK,side*18,53,25,6,18,8);
      box(body,INK,x,69,20,21,18,31);
      box(body,0x51607e,x,80,20,5,6,20);
      box(body,INK,x,84,21,15,6,11);
      box(body,0xf0fcff,x,84,27,13,4,1);
      box(body,0xff293b,x+side*7,76,36,3,2,1);
      for(const [depth,r,len,c] of [[38,9,10,NAVY],[43,9.4,2,FIRE],[47,10,6,INK],
        [50,8,1,0x516791],[51,6.5,1,0x142656],[52,3,1,0x55a5dd]]) {
        part(body,drum,c,x,68,depth,r,len,r,[Math.PI/2,0,0]);
      }
      cameras.push(new T.Matrix4().makeTranslation(x,84,29).premultiply(body.matrixWorld));
    }
    animations.push({phase,body,head,arms,side,guard,cam,staff,presenter});
  }

  const line=['host','cam','guard','press','staff','cam','guard','host','press','staff'];
  const faces=[1,4,2,5,0,7,6,0,3,5];
  for(const side of [-1,1]) {
    for(let i=0;i<line.length;i++) {
      const k=side===-1 || i===9 ? i : [1,3,4,2,7,6,5,8,0][i];
      const role=line[k];
      person(role,side,i,faces[k],role==='staff'?1.76:1.63,17.1-.85*i,
        role==='guard'?1.075:.952+.045*Math.sin(i*17+side));
    }
    for(const i of [1,4,7]) person('staff',side,i+10,i,2.11,16.67-.85*i,1.04);
  }
  finish(parent);

  const glare=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:haloArt(),depthWrite:false,transparent:true,blending:T.AdditiveBlending
  }),2);
  glare.frustumCulled=false;
  parent.add(glare);
  const pose=new T.Matrix4(),size=new T.Vector3();
  let previous=-1;
  return time=>{
    for(const {phase,body,head,arms,side,guard,cam,staff,presenter} of animations) {
      const a=Math.sin(phase+time*2.3),b=Math.sin(time*4.2+phase*.7);
      head.rotation.y=.16*a;
      head.rotation.x=.075*b;
      if(cam) continue;
      body.rotation.z=.032*a;
      body.rotation.x=.024*b+.04;
      const near=side>0?1:0;
      arms[near].rotation.x=guard || staff ? .035*b : .25*a;
      arms[1-near].rotation.x=(guard ? .07 : staff ? .26 : .21)*b;
      arms[1-near].rotation.z=side*(staff ? .29 : presenter ? .22 : .08)*a;
    }
    const tick=Math.floor(time/.89);
    const age=time-tick*.89;
    glare.visible=age<.16;
    if(glare.visible) {
      const flash=cameras[(tick*3)%cameras.length];
      glare.material.opacity=1.6*(1-age/.16);
      glare.setMatrixAt(0,pose.copy(flash).scale(size.set(112,112,1)));
      glare.setMatrixAt(1,pose.copy(flash).scale(size.set(235,15,1)));
      glare.instanceMatrix.needsUpdate=true;
    }
    const click=glare.visible && tick!==previous;
    previous=tick;
    return click;
  };
}
