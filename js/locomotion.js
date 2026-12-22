const T=AFRAME.THREE;
const UP=new T.Vector3(0,1,0);
const SNAP=Math.PI/6;
export const DEFAULT_SPEED=.9;
export const MAX_SPEED=1.5;
export const PERSONAL_SPACE=.72;

function stick(source) {
  const axes=source?.gamepad?.axes;
  // Quest's xr-standard layout reserves axes 0/1 for the touchpad.
  const index=axes?.length>=4 ? 2 : 0;
  return [axes?.[index] || 0,axes?.[index+1] || 0];
}

export class Locomotion {
  constructor(rig) {
    this.rig=rig;
    this.velocity=new T.Vector3();
    this.offset=new T.Vector3();
    this.forward=new T.Vector3(0,0,-1);
    this.target=new T.Vector3();
    this.speed=DEFAULT_SPEED;
    this.reset();
  }

  reset() {
    this.rig.position.set(0,0,0);
    this.rig.rotation.y=0;
    this.velocity.set(0,0,0);
    this.forward.set(0,0,-1);
    this.eyeHeight=null;
    this.turnReady=true;
  }

  update(dt,viewer,left,right,opponent,route) {
    const {rig,offset,forward,velocity,target}=this;
    const {position,orientation}=viewer;
    if (this.eyeHeight===null) {
      this.eyeHeight=position.y;
      rig.position.set(-position.x,0,-position.z);
    }
    if (route?.entering) {
      // Face the tunnel from the current physical heading, also on rematch.
      forward.set(0,0,-1).applyQuaternion(orientation);
      rig.rotation.y=Math.atan2(forward.x,-forward.z);
    }
    const turn=stick(right)[0];
    if (route?.airborne) this.turnReady=false;
    else if (Math.abs(turn)<.30) this.turnReady=true;
    if (this.turnReady && Math.abs(turn)>.72) {
      this.turnReady=false;
      const angle=-Math.sign(turn)*SNAP;
      offset.copy(position).applyAxisAngle(UP,rig.rotation.y);
      rig.position.x+=offset.x;
      rig.position.z+=offset.z;
      rig.rotation.y+=angle;
      offset.applyAxisAngle(UP,angle);
      rig.position.x-=offset.x;
      rig.position.z-=offset.z;
      velocity.applyAxisAngle(UP,angle);
      forward.applyAxisAngle(UP,angle);
    }
    target.set(0,0,-1).applyQuaternion(orientation);
    target.y=0;
    if (target.lengthSq()>.0001) forward.copy(target).normalize().applyAxisAngle(UP,rig.rotation.y);

    offset.copy(position).applyAxisAngle(UP,rig.rotation.y);
    const [x,y]=stick(left);
    this.move(dt,x,y,this.speed,route ? null : opponent,route);
  }

  move(dt,x,y,speed,opponent,route) {
    const {rig,offset,forward,velocity,target}=this;
    if (route?.airborne || route?.entering) {
      route.place(this);
      rig.updateWorldMatrix(true,false);
      return;
    }
    const magnitude=Math.hypot(x,y);
    target.set(0,0,0);
    if (magnitude>.18) {
      const amount=speed*(Math.min(1,magnitude)-.18)/(.82*magnitude);
      target.set(-forward.z*x-forward.x*y,0,forward.x*x-forward.z*y).multiplyScalar(amount);
    }
    velocity.lerp(target,1-Math.exp(-dt*(magnitude>.18?8:15)));
    if (opponent) {
      const x=rig.position.x+offset.x-opponent.x, z=rig.position.z+offset.z-opponent.z;
      const gap=Math.hypot(x,z);
      const inward=gap>0 ? (x*velocity.x+z*velocity.z)/gap : 0;
      const limit=Math.min(0,(PERSONAL_SPACE-gap)/dt);
      if (inward<limit) {
        velocity.x+=(limit-inward)*x/gap;
        velocity.z+=(limit-inward)*z/gap;
      }
    }
    rig.position.addScaledVector(velocity,dt);

    // Resolve the viewer footprint against the tunnel rails or ring ropes.
    // A blocked axis stops independently so diagonal movement slides along it.
    const xWorld=rig.position.x+offset.x, zWorld=rig.position.z+offset.z;
    const xBound=route ? T.MathUtils.clamp(xWorld,-route.width,route.width) : T.MathUtils.clamp(xWorld,-2.69,2.69);
    const zBound=route ? T.MathUtils.clamp(zWorld,route.pad,route.startZ) : T.MathUtils.clamp(zWorld,-3.63,1.75);
    if (xWorld!==xBound) velocity.x=0;
    if (zWorld!==zBound) velocity.z=0;
    rig.position.x+=xBound-xWorld;
    rig.position.z+=zBound-zWorld;
    rig.updateWorldMatrix(true,false);
  }
}
