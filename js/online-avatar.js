import {paint,emblem} from './arena-art.js';

const T=AFRAME.THREE;
const DOWN=new T.Vector3(0,-1,0);
const FACE_CAMERA=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);

// Reuse the Blender vertex positions, indices, normals and leather maps. Only
// the avatar's paint and feedback materials need to differ from the originals.
function repaint(mesh,glove) {
  const source=mesh.geometry;
  if (!source.attributes.color) return;
  const geo=new T.BufferGeometry();
  geo.setIndex(source.index);
  for (const key in source.attributes) geo.setAttribute(key,source.attributes[key]);
  const rgb=source.attributes.color.clone();
  for (let i=0;i<rgb.count;i++) {
    const r=rgb.getX(i),g=rgb.getY(i),b=rgb.getZ(i);
    if (glove) {
      if (g>.07 && b>2*r) rgb.setXYZ(i,b*1.23,g*.15,b*.027);
    } else if (r>3*g && r>3*b) {
      rgb.setXYZ(i,r*.33,g*1.45,r*1.12);
    }
  }
  geo.setAttribute('color',rgb);
  mesh.geometry=geo;
}

function teamBadge() {
  const map=paint(128,128,c=>{
    c.fillStyle='#080f20';
    c.fillRect(0,0,128,128);
    emblem(c,64,64,96,'#e8f2ff');
    c.fillStyle='#ae71ff';
    c.fillRect(0,2,128,7);
    c.fillRect(0,119,128,7);
  });
  const badge=new T.Mesh(new T.PlaneGeometry(.114,.106),new T.MeshBasicMaterial({map}));
  badge.position.set(0,.056,.26);
  return badge;
}

export class OnlineAvatar {
  constructor(scene,robot,hands) {
    this.group=new T.Group();
    this.group.name='Online opponent';
    this.body=new T.Group();
    this.group.add(this.body);
    scene.add(this.group);
    this.shellLights=[];
    this.gloveLights=[];
    const paints=new Map();
    const copy=(part,parent,glove=false)=>{
      const obj=part.clone();
      obj.traverse(mesh=>{
        if (!mesh.isMesh) return;
        repaint(mesh,glove);
        const original=mesh.material;
        if (!paints.has(original)) {
          const mat=original.clone();
          if (mat.name==='Flux | amber emitters') {
            mat.color.setHex(0x251641);
            mat.emissive.setHex(0xb38fff);
            mat.emissiveIntensity=1.65;
          } else if (mat.name==='Coolant light') {
            mat.emissive.setHex(0xff7228);
          } else if (mat.emissive) {
            mat.emissive.setHex(glove?0x45edff:0xff5424);
            mat.emissiveIntensity=0;
            (glove?this.gloveLights:this.shellLights).push(mat);
          }
          paints.set(original,mat);
        }
        mesh.material=paints.get(original);
      });
      parent.add(obj);
      return obj;
    };
    const p=robot.parts;
    this.head=copy(p.Head,this.group);
    this.torso=copy(p.Torso,this.body);
    this.torso.add(teamBadge());
    this.shadow=robot.shadow.clone();
    this.shadow.visible=true;
    this.shadow.position.set(0,.009,0);
    this.body.add(this.shadow);
    this.limbs=hands.map((hand,i)=>{
      // The remote left shoulder is on our right when facing us.
      const suffix=i===0?'R':'L';
      const fist=new T.Group();
      this.group.add(fist);
      const glove=copy(hand.art || p['Fist'+suffix],fist,true);
      glove.position.set(0,0,0);
      if (!hand.art) glove.quaternion.copy(FACE_CAMERA);
      return {
        side:i===0?1:-1,fist,
        upper:copy(p['Upper'+suffix],this.body),fore:copy(p['Fore'+suffix],this.body),
        thigh:copy(p['Thigh'+suffix],this.body),shin:copy(p['Shin'+suffix],this.body),
        foot:copy(p['Foot'+suffix],this.body)
      };
    });
    this.direction=new T.Vector3();
    this.bend=new T.Vector3();
    this.wrist=new T.Vector3();
    this.local=new T.Quaternion();
    this.rotation=new T.Quaternion();
    this.hide();
  }

  hide() {
    this.group.visible=false;
    this.speed=this.step=this.flash=0;
  }

  impact(blocked) {
    this.blocked=blocked;
    this.flash=1;
  }

  // Solve the two rigid arm segments toward the cuff. Only the intermediate
  // elbow is inferred; the glove pivot always stays at the tracked position.
  arm(limb,pose,alpha,height) {
    const {side,upper,fore,fist}=limb;
    const weight=fist.visible?alpha:1;
    upper.visible=fore.visible=fist.visible=!!pose?.active;
    if (!fist.visible) return;
    fist.position.lerp(pose.position,weight);
    fist.quaternion.slerp(pose.quaternion,weight);
    const wrist=this.wrist.set(0,-.017,.106).applyQuaternion(fist.quaternion)
      .add(fist.position).sub(this.body.position).applyQuaternion(this.local);
    const shoulder=upper.position.set(.365*side,height+.11,0);
    const axis=this.direction.subVectors(wrist,shoulder);
    const distance=axis.length();
    axis.normalize();
    const pole=this.bend.set(side*.48,-1,-.24);
    pole.addScaledVector(axis,-pole.dot(axis));
    if (pole.lengthSq()<1e-6) pole.crossVectors(axis,DOWN);
    pole.normalize();
    const arc=Math.sqrt(Math.max(0,.345**2-.25*distance**2));
    const elbow=fore.position.copy(shoulder).lerp(wrist,.5).addScaledVector(pole,arc);
    upper.quaternion.setFromUnitVectors(DOWN,axis.subVectors(elbow,shoulder).normalize());
    fore.quaternion.setFromUnitVectors(DOWN,axis.subVectors(wrist,elbow).normalize());
    upper.scale.y=fore.scale.y=Math.max(1,distance/.69);
  }

  // Inputs are already in this arena's world space. Smoothing is visual
  // only. Reacquisition and large spawn changes snap without a ghost trail.
  update(dt,pose) {
    if (!pose) return this.hide();
    const {head,body,torso}=this;
    const snap=!this.group.visible || head.position.distanceToSquared(pose.head.position)>1.44;
    this.group.visible=true;
    const alpha=snap?1:1-Math.exp(-38*dt);
    head.position.lerp(pose.head.position,alpha);
    // WebXR looks along -Z; the helmet geometry looks along +Z.
    this.rotation.copy(pose.head.quaternion).multiply(FACE_CAMERA);
    head.quaternion.slerp(this.rotation,alpha);
    const {x,y,z}=head.position;
    const speed=snap?0:Math.hypot(x-body.position.x,z-body.position.z)/Math.max(dt,.001);
    this.speed=T.MathUtils.damp(this.speed,Math.min(speed,1.6),12,dt);
    this.step+=this.speed*7*dt;
    body.position.set(x,0,z);
    const forward=this.direction.set(0,0,1).applyQuaternion(head.quaternion);
    if (forward.x**2+forward.z**2>.01) {
      const turn=Math.atan2(forward.x,forward.z)-body.rotation.y;
      body.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(snap?1:1-Math.exp(-12*dt));
    }
    this.local.copy(body.quaternion).invert();
    const height=Math.max(.57,y-.36);
    torso.position.set(0,height,0);
    torso.rotation.set(this.blocked?0:-.09*this.flash,0,0);
    const scale=(height-.47)/.9;
    for (let i=0;i<2;i++) {
      const leg=this.limbs[i],side=leg.side;
      const stride=Math.sin(this.step)*side*this.speed*.09;
      const lift=Math.max(0,Math.cos(this.step)*side)*this.speed*.055;
      leg.thigh.scale.y=leg.shin.scale.y=scale;
      leg.thigh.position.set(side*.19,height-.37,0);
      leg.thigh.rotation.x=-stride;
      leg.shin.position.set(side*.22,.1+.43*scale+lift*.5,stride*.48);
      leg.shin.rotation.x=-stride;
      leg.foot.position.set(side*.245,.087+lift,stride+side*.08);
      leg.foot.rotation.y=side*.18;
      this.arm(leg,pose.hands[i],alpha,height);
    }
    for (const mat of this.shellLights) mat.emissiveIntensity=this.blocked?0:this.flash*.65;
    for (const mat of this.gloveLights) mat.emissiveIntensity=this.blocked?this.flash*.55:0;
    this.flash=Math.max(0,this.flash-dt*6);
  }
}
