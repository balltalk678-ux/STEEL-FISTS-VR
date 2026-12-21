const T=AFRAME.THREE;
const TARGET_RADIUS=.185;
const HAND_COLOURS=['#54ffab','#ff86d9'];
const idleColour=0x70cfff;
const acceptedColour=0x54ffab;
const contactColour=0xffb247;
const vectorText=v=>[v.x,v.y,v.z].map(n=>n.toFixed(3)).join('  ');
const angleText=e=>[e.x,e.y,e.z].map(n=>Math.round(T.MathUtils.radToDeg(n))+'°').join('  ');
const yesNo=value=>value ? 'yes' : 'no';
const triangle=new T.Triangle();
const localPoint=new T.Vector3(), nearest=new T.Vector3(), worldScale=new T.Vector3();

// Compare the target against the actual indexed triangles, independently
// of GloveCollider. The VR shell and knuckle panel use uniform scale.
function surfaceTouches(mesh,point) {
  const {geometry}=mesh;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  mesh.worldToLocal(localPoint.copy(point));
  const radius=TARGET_RADIUS/mesh.getWorldScale(worldScale).x;
  const bounds=geometry.boundingSphere;
  if (localPoint.distanceToSquared(bounds.center)>(bounds.radius+radius)**2) return false;
  const {index,attributes}=geometry;
  for (let i=0;i<index.count;i+=3) {
    triangle.a.fromBufferAttribute(attributes.position,index.getX(i));
    triangle.b.fromBufferAttribute(attributes.position,index.getX(i+1));
    triangle.c.fromBufferAttribute(attributes.position,index.getX(i+2));
    triangle.closestPointToPoint(localPoint,nearest);
    if (nearest.distanceToSquared(localPoint)<=radius*radius) return true;
  }
  return false;
}

function makeReading() {
  const axes=new T.AxesHelper(.105);
  axes.material.depthTest=false;
  axes.material.depthWrite=false;
  axes.material.transparent=true;
  axes.renderOrder=5;
  axes.visible=false;
  return {
    axes, rotation:new T.Euler(), glove:new T.Vector3(),
    aim:new T.Vector3(), tracked:false, spent:false, swept:false, last:null
  };
}

// An isolated test of the current VR punch gates in game.js, in their
// evaluation order. No robot, scoring, hand.spent or fight timers are used.
function punchDecision(reading,hand,cooldown) {
  if (!reading.tracked) return reading.reason;
  if (cooldown>0) return 'Cooldown · '+Math.ceil(cooldown*1000)+' ms left';
  if (hand.grip) return 'Grip held · punch disabled';
  if (reading.spent) return 'Already hit · reset below 0.15 m/s';
  if (reading.speed<=.30) return 'Speed must exceed 0.30 m/s';
  if (!reading.swept) return 'Sweep missed target';
  if (reading.dot<0) return 'Moving away · negative dot product';
  return 'Punch accepted';
}

export class TargetDiagnostics {
  constructor(scene,input,robot) {
    this.input=input;
    this.robot=robot;
    this.robotVisible=robot.root.visible;
    this.shadowVisible=robot.shadow.visible;
    robot.root.visible=false;
    robot.shadow.visible=false;
    // Normal input and locomotion, without collision against a hidden opponent.
    this.emptyRing={root:{position:null}};
    this.group=new T.Group();
    scene.add(this.group);
    this.target=new T.Mesh(
      new T.SphereGeometry(TARGET_RADIUS,32,20),
      new T.MeshBasicMaterial({color:idleColour,transparent:true,opacity:.42,depthWrite:false})
    );
    const grid=new T.Mesh(new T.SphereGeometry(TARGET_RADIUS,16,10),
      new T.MeshBasicMaterial({wireframe:true,color:0xe2f6ff,transparent:true,opacity:.38,depthWrite:false}));
    this.target.add(grid);
    this.group.add(this.target);
    this.readings=input.hands.map(hand=>{
      hand.collider.showDebug(true,scene);
      const reading=makeReading();
      this.group.add(reading.axes);
      return reading;
    });

    const canvas=document.createElement('canvas');
    canvas.width=1200;
    canvas.height=560;
    this.ctx=canvas.getContext('2d');
    this.texture=new T.CanvasTexture(canvas);
    this.texture.colorSpace=T.SRGBColorSpace;
    this.texture.generateMipmaps=false;
    this.texture.minFilter=T.LinearFilter;
    this.panel=new T.Mesh(new T.PlaneGeometry(2.1,.98),
      new T.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,depthTest:false,fog:false}));
    this.panel.renderOrder=2;
    this.group.add(this.panel);
    this.group.visible=false;
    this.cooldown=0;
    this.redrawIn=0;
  }

  place() {
    const {head,locomotion}=this.input;
    const direction=locomotion.forward;
    this.target.position.copy(head).addScaledVector(direction,.69);
    this.target.position.y-=.235;
    this.panel.position.copy(head).addScaledVector(direction,1.65);
    this.panel.position.y+=.56;
    this.panel.rotation.y=Math.atan2(-direction.x,-direction.z);
    this.group.visible=true;
  }

  measure(hand,reading,frame,space) {
    const pose=hand.active && frame.getPose(hand.source.gripSpace,space);
    reading.tracked=Boolean(pose);
    reading.axes.visible=reading.tracked;
    if (!pose) {
      reading.reason=!this.input.roomReady ? 'Headset tracking lost' :
        hand.source ? 'Grip pose unavailable' : 'No tracked grip controller';
      reading.swept=false;
      reading.overlap=false;
      reading.meshOverlap=false;
      return;
    }

    // Read gripSpace directly. Express the grip, mesh and collider in the
    // same world frame even after moving the rig or snap-turning.
    const {rig}=this.input;
    const {axes,glove,aim}=reading;
    rig.localToWorld(axes.position.copy(pose.transform.position));
    axes.quaternion.copy(pose.transform.orientation).premultiply(rig.quaternion);
    reading.rotation.setFromQuaternion(axes.quaternion,'XYZ');
    hand.glove.getWorldPosition(glove);
    const point=this.target.position;
    const collider=hand.collider;
    reading.meshOverlap=surfaceTouches(hand.glove,point) || surfaceTouches(hand.knuckles,point);
    reading.overlap=collider.touches(point,point,TARGET_RADIUS);
    reading.swept=collider.touches(point,point,TARGET_RADIUS,true);
    reading.gap=point.distanceTo(collider.center)-collider.radius-TARGET_RADIUS;
    reading.speed=hand.velocity.length();
    reading.dot=hand.velocity.dot(aim.subVectors(point,hand.previous));
    if (reading.speed<.15) reading.spent=false;
  }

  update(dt,xr) {
    this.input.update(dt,xr,this.emptyRing,false);
    if (!this.group.visible && this.input.roomReady) this.place();
    if (!this.group.visible) return;
    this.cooldown=Math.max(0,this.cooldown-dt);
    const frame=xr.getFrame(), space=xr.getReferenceSpace();
    let touching=false;
    for (const [index,reading] of this.readings.entries()) {
      const hand=this.input.hands[index];
      const wasTouching=reading.swept || reading.meshOverlap;
      this.measure(hand,reading,frame,space);
      reading.reason=punchDecision(reading,hand,this.cooldown);
      const accepted=reading.reason==='Punch accepted';
      if (accepted) {
        reading.spent=true;
        this.cooldown=.13;
      }
      // Keep the initial rejection for inspection after withdrawal. A
      // successful hit in that same contact supersedes its first sample.
      if ((reading.swept || reading.meshOverlap) && (!wasTouching || accepted)) {
        reading.last={
          reason:reading.reason, speed:reading.speed, rotation:angleText(reading.rotation), accepted,
          mesh:reading.meshOverlap, overlap:reading.overlap, sweep:reading.swept
        };
        this.redrawIn=0;
      }
      touching ||= reading.overlap;
    }
    this.target.material.color.setHex(this.cooldown>0 ? acceptedColour : touching ? contactColour : idleColour);
    this.redrawIn-=dt;
    if (this.redrawIn<=0) {
      this.draw();
      this.redrawIn=.08;
    }
  }

  draw() {
    const c=this.ctx;
    c.fillStyle='#071320';
    c.fillRect(0,0,1200,560);
    c.textAlign='center';
    c.fillStyle='#e9f6ff';
    c.font='bold 28px sans-serif';
    c.fillText('STATIONARY TARGET     /     WORLD XYZ IN METRES',600,39);
    c.font='23px monospace';
    c.fillStyle='#adc6de';
    c.fillText('Target  '+vectorText(this.target.position)+'     Radius  '+TARGET_RADIUS+' m',600,74);
    c.textAlign='left';
    for (const [index,r] of this.readings.entries()) {
      const x=22+600*index;
      const {collider,grip}=this.input.hands[index];
      c.fillStyle=HAND_COLOURS[index];
      c.font='bold 26px sans-serif';
      c.fillText(index ? 'RIGHT' : 'LEFT',x,115);
      if (r.tracked) {
        c.fillStyle='#e9f6ff';
        c.font='24px monospace';
        const rows=[
          'Grip XYZ     '+vectorText(r.axes.position),
          'Rotation XYZ '+angleText(r.rotation),
          'Glove XYZ    '+vectorText(r.glove),
          'Collider XYZ '+vectorText(collider.center),
          'Gap '+Math.round(1000*r.gap)+' mm   Grip button '+(grip?'down':'up'),
          'Mesh '+yesNo(r.meshOverlap)+'   Overlap '+yesNo(r.overlap)+'   Sweep '+yesNo(r.swept),
          'Speed '+r.speed.toFixed(3)+' m/s   Dot '+r.dot.toFixed(4)
        ];
        rows.forEach((row,i)=>c.fillText(row,x,150+34*i,556));
      }
      c.font='bold 25px sans-serif';
      c.fillStyle=r.reason==='Punch accepted' ? '#54ffab' : '#ffcf82';
      c.fillText('Punch check   '+r.reason,x,392,556);
      c.fillStyle=r.last?.accepted ? '#54ffab' : '#daedff';
      c.fillText('Last contact   '+(r.last?.reason ?? 'None'),x,428,556);
      if (r.last) {
        c.font='22px monospace';
        c.fillText(r.last.speed.toFixed(3)+' m/s    '+r.last.rotation,x,456,556);
        c.fillText('Mesh '+yesNo(r.last.mesh)+'   Overlap '+yesNo(r.last.overlap)+'   Sweep '+yesNo(r.last.sweep),x,482,556);
      }
    }
    c.fillStyle='#233c50';
    c.fillRect(599,95,2,390);
    c.fillRect(22,493,1156,2);
    c.textAlign='center';
    c.fillStyle='#c7dfed';
    c.font='24px sans-serif';
    c.fillText('Move gently into the sphere. Try the same path at different wrist angles. Exit VR to finish.',600,534,1150);
    this.texture.needsUpdate=true;
  }

  dispose() {
    this.robot.root.visible=this.robotVisible;
    this.robot.shadow.visible=this.shadowVisible;
    this.group.removeFromParent();
    this.group.traverse(object=>{
      object.geometry?.dispose();
      object.material?.dispose();
    });
    this.texture.dispose();
  }
}
