import {Locomotion} from './locomotion.js';
import {GloveCollider} from './glove.js';

const T=AFRAME.THREE;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const GLOVE_OFFSET=V(0,.017,-.073);
const DESKTOP_SCALE=V(.111,.104,.148);
// Keep the forward reach of the original neutral grip at every wrist angle.
const CONTACT_RADIUS=DESKTOP_SCALE.z;
const desktopOffset=V();

export class Input {
  constructor(rig, camera, command) {
    this.camera=camera;
    this.rig=rig;
    this.locomotion=new Locomotion(rig);
    this.sources=[null,null];
    this.keys=new Set();
    this.head=V(0,1.67,0);
    this.viewerRotation=new T.Quaternion();
    this.lean=V();
    this.xr=false;
    this.roomReady=false;
    this.session=null;
    this.desktopPad=new T.BoxGeometry(.159,.05,.099);
    // A curved knuckle panel follows the round VR shell as the hand turns.
    this.vrPad=new T.SphereGeometry(CONTACT_RADIUS+.0005,14,6,Math.PI*1.5-.85,1.7,.24,.68);
    this.hands=[-1,1].map(side=>{
      const root=new T.Group();
      const glove=new T.Mesh(new T.SphereGeometry(1,14,10),new T.MeshStandardMaterial({
        color:side<0?0x126b90:0x167b88,metalness:.27,roughness:.42
      }));
      glove.scale.copy(DESKTOP_SCALE);
      root.add(glove);
      const knuckles=new T.Mesh(this.desktopPad,new T.MeshStandardMaterial({
        color:0x1e3046,roughness:.46
      }));
      knuckles.position.set(0,.085,-.091).sub(GLOVE_OFFSET);
      root.add(knuckles);
      const cuff=new T.Mesh(new T.CylinderGeometry(.078,.091,.081,12),new T.MeshStandardMaterial({
        color:0x142537,roughness:.45
      }));
      cuff.rotation.x=Math.PI/2;
      cuff.position.set(0,0,.075).sub(GLOVE_OFFSET);
      root.add(cuff);
      const stripe=new T.Mesh(new T.TorusGeometry(.083,.008,5,12),new T.MeshBasicMaterial({color:0x51f6e6}));
      stripe.position.set(0,0,.085).sub(GLOVE_OFFSET);
      root.add(stripe);
      rig.add(root);
      const collider=new GloveCollider(glove,CONTACT_RADIUS,side<0 ? 0x38ff97 : 0xff50cd);
      return {side,root,glove,knuckles,collider,position:collider.center,previous:collider.previous,
        velocity:V(),origin:V(),target:V(),active:false,age:1,spent:false,pending:false,source:null};
    });
    window.addEventListener('keydown',event=>{
      if (event.altKey || event.ctrlKey || event.metaKey || this.xr) return;
      if (event.target instanceof HTMLInputElement && event.target.type==='text') return;
      const code=event.code;
      if (!['KeyJ','KeyK','KeyA','KeyD','KeyS','Space','Enter'].includes(code)) return;
      if (event.target instanceof HTMLButtonElement && ['Space','Enter'].includes(code)) return;
      event.preventDefault();
      this.keys.add(code);
      if (event.repeat) return;
      if (code==='Enter') command();
      if (code==='KeyJ') this.hands[0].pending=true;
      if (code==='KeyK') this.hands[1].pending=true;
    });
    window.addEventListener('keyup',event=>this.keys.delete(event.code));
    window.addEventListener('blur',()=>this.clear());
    this.select=()=>command();
  }

  clear() {
    this.keys.clear();
    for (const hand of this.hands) {
      hand.pending=false;
      hand.age=1;
      hand.spent=false;
      hand.active=false;
      hand.velocity.set(0,0,0);
    }
  }

  setXR(session) {
    if (this.session) this.session.removeEventListener('selectstart',this.select);
    this.session=session;
    this.xr=Boolean(session);
    this.roomReady=false;
    this.locomotion.reset();
    this.clear();
    for (const {glove,knuckles} of this.hands) {
      if (this.xr) {
        glove.scale.setScalar(CONTACT_RADIUS);
        knuckles.geometry=this.vrPad;
        knuckles.position.set(0,0,0);
      } else {
        glove.scale.copy(DESKTOP_SCALE);
        knuckles.geometry=this.desktopPad;
        knuckles.position.set(0,.085,-.091).sub(GLOVE_OFFSET);
      }
    }
    if (session) session.addEventListener('selectstart',this.select);
  }

  update(dt,xrManager,robot,live,route) {
    const frame=this.xr ? xrManager.getFrame() : null;
    const space=this.xr ? xrManager.getReferenceSpace() : null;
    if (this.xr) {
      const viewer=frame && space && frame.getViewerPose(space);
      this.roomReady=Boolean(viewer);
      this.sources.fill(null);
      for (const source of this.session.inputSources) {
        if (!source.gripSpace) continue;
        if (source.handedness==='left') this.sources[0]=source;
        if (source.handedness==='right') this.sources[1]=source;
      }
      if (viewer) {
        this.locomotion.update(dt,viewer.transform,this.sources[0],this.sources[1],route?null:robot.root.position,route);
        this.viewerRotation.copy(viewer.transform.orientation).premultiply(this.rig.quaternion);
        this.rig.localToWorld(this.head.copy(viewer.transform.position));
      } else {
        this.locomotion.velocity.set(0,0,0);
      }
    } else if (route) {
      route.desktop(dt,this);
    } else {
      const x=(Number(this.keys.has('KeyD'))-Number(this.keys.has('KeyA')))*.34;
      const y=this.keys.has('KeyS') ? -.38 : 0;
      this.lean.x=T.MathUtils.damp(this.lean.x,x,16,dt);
      this.lean.y=T.MathUtils.damp(this.lean.y,y,16,dt);
      this.head.set(this.lean.x,1.67+this.lean.y,0);
      this.camera.position.copy(this.head);
      this.camera.rotation.z=-this.lean.x*.26;
    }
    for (let i=0;i<2;i++) {
      const hand=this.hands[i], {root,side}=hand;
      const wasActive=hand.active && (!this.xr || hand.source===this.sources[i]);
      if (wasActive) hand.collider.samplePrevious();
      if (this.xr) {
        const source=this.sources[i];
        const pose=this.roomReady && source && frame.getPose(source.gripSpace,space);
        hand.active=Boolean(pose);
        hand.source=source;
        if (pose) {
          // Offset in rig space. Only the artwork turns around the grip anchor.
          root.position.copy(pose.transform.position).add(GLOVE_OFFSET);
          root.quaternion.copy(pose.transform.orientation);
        }
      } else {
        hand.active=true;
        const guard=this.keys.has('Space');
        hand.origin.set(this.head.x+side*(guard?.20:.26),this.head.y-(guard?.16:.35),guard?-.31:-.35);
        if (route?.online) hand.origin.z+=this.head.z;
        if (route && !route.online) {
          // Keep the foreground gloves at the bottom of the desktop shot
          // as the camera looks down over the ring. XR always uses gripSpace.
          hand.origin.set(side*.32,-.425,-.43).applyQuaternion(this.camera.quaternion).add(this.camera.position);
        }
        if (hand.pending && hand.age>.32 && live && !guard) {
          hand.age=0;
          hand.spent=false;
          hand.target.copy(i ? robot.center : robot.head);
          // Preserve some miss distance when the boxer is outside reach.
          hand.target.sub(this.head).clampLength(0,1.23).add(this.head);
        }
        hand.pending=false;
        hand.age+=dt;
        const p=Math.max(0,Math.min(hand.age/.13,1,(.34-hand.age)/.17));
        root.position.copy(hand.origin).lerp(hand.target,p);
        root.rotation.set(-.18*(1-p),-side*.14,side*.11*(1-p),'YXZ');
        root.position.add(desktopOffset.copy(GLOVE_OFFSET).applyQuaternion(root.quaternion));
      }
      root.visible=hand.active;
      hand.collider.update(wasActive);
      if (!hand.active) continue;
      hand.velocity.subVectors(hand.position,hand.previous).divideScalar(dt);
      if (this.xr && hand.velocity.lengthSq()<.15**2) hand.spent=false;
    }
  }

  buzz(hand, strength) {
    const pad=hand?.source?.gamepad;
    const actuator=pad?.hapticActuators?.[0];
    if (actuator?.pulse) Promise.resolve(actuator.pulse(strength,65)).catch(()=>{});
  }
}

