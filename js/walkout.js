import {buildTunnel} from './tunnel.js';
import {buildStage} from './launch-stage.js';
import {WalkoutSound} from './walkout-sound.js';

const T=AFRAME.THREE;
const FLIGHT_SECONDS=2.4;
const EXIT=8.7;
const skipDown=input=>input.sources.some(s=>s?.gamepad?.buttons?.[4]?.pressed);

// One reusable entrance per scene. The tracked view and hands remain children
// of the same rig through the walk, the jump, and the handoff to the referee.
export class Walkout {
  constructor(scene,arena,feedback) {
    this.scene=scene;
    this.arena=arena;
    this.sound=new WalkoutSound(feedback);
    this.startZ=18.5;
    this.pad=4.48;
    this.width=.72;
    this.takeoff=new T.Vector3();
    this.destination=new T.Vector3();
    this.countdown=false;
    this.keys=new Set();
    // Bake the crew and signs while the title screen is idle, before XR
    // locomotion starts. An immediate Start still builds them synchronously.
    document.fonts.ready.then(()=>window.requestIdleCallback?.(()=>{
      if (!this.tunnel) this.build();
    },{timeout:1500}));
  }

  build() {
    this.tunnel=new T.Group();
    this.stage=new T.Group();
    this.animateTunnel=buildTunnel(this.tunnel);
    this.runway=buildStage(this.stage);
  }

  start(input,robot) {
    if (!this.tunnel) this.build();
    this.scene.add(this.tunnel,this.stage);
    this.phase='tunnel';
    this.entering=true;
    this.airborne=false;
    this.skipReady=!skipDown(input);
    this.progress=this.flight=this.elapsed=0;
    this.keys.clear();
    this.tunnel.visible=true;
    this.stage.visible=false;
    this.arena.openEntrance(true);
    this.arena.bowl.visible=false;
    robot.shadow.visible=robot.root.visible=false;
    robot.root.position.set(0,0,-1.12);
    robot.root.rotation.y=0;
    input.clear();
    if (!input.xr) input.locomotion.reset();
    input.locomotion.velocity.set(0,0,0);
    this.sound.start();
  }

  place({rig,offset}) {
    if (this.entering) {
      rig.position.set(-offset.x,0,this.startZ-offset.z);
      this.entering=false;
      return;
    }
    // Horizontal easing and one continuous arc. Move the tracking origin,
    // never the headset pose. Physical head movement stays live in flight.
    const t=this.flight;
    rig.position.lerpVectors(this.takeoff,this.destination,t*t*(3-2*t));
    rig.position.y=4.1*Math.sin(Math.PI*t);
  }

  desktop(dt,input) {
    const held=(letter,arrow)=>Number(input.keys.has(letter)||this.keys.has(letter)||this.keys.has(arrow));
    const x=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft');
    const y=held('KeyS','ArrowDown')-held('KeyW','ArrowUp');
    const {locomotion,camera,rig}=input;
    locomotion.offset.set(0,0,0);
    locomotion.move(dt,x,y,1.78,null,this);
    camera.position.set(0,1.67,0);
    camera.rotation.set(-.08-.58*Math.sin(Math.PI*this.flight),0,0);
    rig.localToWorld(input.head.copy(camera.position));
  }

  update(dt,input,robot) {
    this.elapsed+=dt;
    if (input.xr) {
      // A or X is menu-only. Require release first if held on entry.
      const pressed=skipDown(input);
      if (!pressed) this.skipReady=true;
      if (pressed && this.skipReady) return 'skip';
    }
    const z=input.head.z;
    this.progress=T.MathUtils.clamp((this.startZ-z)/(this.startZ-this.pad),0,1);
    this.sound.update(dt,this.progress);
    const outside=z<12.22 || this.airborne;
    this.stage.visible=this.arena.bowl.visible=outside;
    robot.shadow.visible=robot.root.visible=outside;
    if (outside) robot.update(dt,input.head,false,input.locomotion.eyeHeight ?? 1.67);
    const gate=T.MathUtils.smoothstep(7.9-z,0,2);
    this.runway.closeGate(gate);
    this.tunnel.visible=gate<1;
    if (this.tunnel.visible && this.animateTunnel(this.elapsed,z) && z>EXIT) this.sound.shutter();
    if (!this.airborne) {
      if (this.phase==='tunnel' && z<=EXIT) this.sound.reveal();
      this.phase=z<=EXIT ? 'reveal' : 'tunnel';
    }
    if (!this.airborne && z<=this.pad+.001) {
      this.phase='launch';
      this.airborne=true;
      this.takeoff.copy(input.rig.position);
      this.destination.copy(this.takeoff);
      this.destination.x-=input.head.x;
      this.destination.z-=z;
      input.locomotion.velocity.set(0,0,0);
      this.sound.launch();
      for (const hand of input.hands) input.buzz(hand,.34);
    }
    if (outside) this.runway.update(this.elapsed,this.phase,this.flight);
    if (this.flight===1) return 'land';
    if (this.airborne) this.flight=Math.min(1,this.flight+dt/FLIGHT_SECONDS);
    return null;
  }

  finish(input,robot,skipped) {
    this.keys.clear();
    this.scene.remove(this.tunnel);
    this.stage.visible=!skipped;
    if (skipped) this.scene.remove(this.stage);
    this.arena.openEntrance(false);
    this.arena.bowl.visible=true;
    robot.root.visible=robot.shadow.visible=true;
    this.sound.land(skipped);
    if (!skipped) {
      this.runway.land();
      for(const hand of input.hands) input.buzz(hand,.85);
    }
    // Remove only the path's translation. Preserve yaw, seated height,
    // grip offsets and the player's movement speed.
    const {rig,head,locomotion}=input;
    if (skipped && !this.entering) {
      rig.position.x-=head.x;
      rig.position.z-=head.z;
      head.x=head.z=0;
    }
    head.y-=rig.position.y;
    rig.position.y=0;
    if (!input.xr) {
      locomotion.reset();
      input.camera.rotation.set(0,0,0);
      head.set(0,1.67,0);
      input.camera.position.copy(head);
    }
    rig.updateWorldMatrix(true,false);
    locomotion.velocity.set(0,0,0);
    input.clear();
    this.countdown=true;
    this.number=null;
    return skipped ? 3 : 3.55;
  }

  count(dt,remaining) {
    if (this.stage.visible) {
      this.elapsed+=dt;
      this.runway.update(this.elapsed,'landing',1);
      if (remaining<=2.55) {
        this.stage.visible=false;
        this.scene.remove(this.stage);
      }
    }
    const number=Math.max(0,Math.ceil(remaining));
    if (number>3 || this.number===number) return null;
    this.number=number;
    this.sound.count(number);
    if (!number) this.countdown=false;
    return number;
  }
}
