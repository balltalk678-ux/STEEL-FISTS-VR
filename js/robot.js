import {PERSONAL_SPACE} from './locomotion.js';
import {difficulties} from './difficulty.js';

const T = AFRAME.THREE;
const V = () => new T.Vector3();
const clamp = T.MathUtils.clamp;
const smooth = x => { x=clamp(x,0,1); return x*x*(3-2*x); };
const roll = (a,b) => a+Math.random()*(b-a);
const DOWN = new T.Vector3(0,-1,0);
const GUARD_DISTANCE=1.01;
const RESET_DISTANCE=1.09;
const MIN_X=-2.42, MAX_X=2.42, MIN_Z=-3.38, MAX_Z=1.46;
const ATTACKS = {
  jab: {wind:.48, flight:.18, recover:.29, damage:11, step:.28},
  cross: {wind:.64, flight:.21, recover:.37, damage:16, step:.34},
  hook: {wind:.69, flight:.26, recover:.40, damage:18, step:.29},
};

export class Robot {
  constructor(entity, shadow) {
    this.level=difficulties[0];
    this.root=entity.object3D;
    this.shadow=shadow;
    this.parts={};
    this.arms=['L','R'].map((suffix,i) => ({
      suffix, side:i ? 1 : -1, hand:V(), previous:V(), elbow:V(), oldElbow:V(),
      shoulderLocal:V(), fistLocal:V(), elbowLocal:V(), aim:V()
    }));
    this.attackAim=V();
    this.center=V();
    this.head=V();
    this.radial=V();
    this.reset(1);
  }

  load(model) {
    for (const name of ['Torso','Head', ...this.arms.flatMap(({suffix}) =>
      ['Upper','Fore','Fist','Thigh','Shin','Foot'].map(part => part+suffix))]) {
      this.parts[name]=model.getObjectByName(name);
      if (!this.parts[name]) throw Error('Missing robot part '+name);
    }
    // Keep the model hierarchy intact, with independent rigid shells.
    this.ready=true;
  }

  reset(round, head, forward) {
    this.round=round;
    const position=this.root.position;
    position.set(0,0,-1.12);
    if (head && forward) {
      position.set(clamp(head.x+forward.x*1.12,MIN_X,MAX_X),0,
        clamp(head.z+forward.z*1.12,MIN_Z,MAX_Z));
      if (Math.hypot(position.x-head.x,position.z-head.z)<.82) {
        position.set(clamp(head.x-forward.x*1.12,MIN_X,MAX_X),0,
          clamp(head.z-forward.z*1.12,MIN_Z,MAX_Z));
      }
    }
    this.root.rotation.y=0;
    this.clock=0;
    this.walk=0;
    this.height=1;
    this.direction=Math.random()<.5 ? -1 : 1;
    this.combo=[];
    this.lastAttack='';
    this.transition('circle',roll(.4,.85)*this.level.rest);
  }

  transition(state, duration) {
    this.state=state;
    this.age=0;
    this.duration=duration;
  }

  chooseAttack(target, next) {
    const choices=['jab','jab','cross','hook'].filter(type => type!==this.lastAttack);
    const type=next || choices[Math.floor(Math.random()*choices.length)];
    this.lastAttack=type;
    this.arm=type==='cross' ? 1 : type==='jab' ? 0 : Number(Math.random()<.55);
    const base=ATTACKS[type];
    this.attack={...base,damage:Math.round(base.damage*this.level.damage)};
    this.attackAim.copy(target);
    this.spent=false;
    this.transition('attack',this.attack.wind+this.attack.flight+this.attack.recover);
  }

  threaten() {
    if (this.state!=='circle' || this.age<.12 || Math.random()>.43) return;
    this.transition(Math.random()<.55 ? 'block' : 'slip',roll(.30,.51));
  }

  recoil(kind) {
    this.combo=[];
    this.transition(kind,kind==='stagger' ? .76 : .24);
  }

  takeHit(stagger) {
    // Committed punches still take full damage. Staggers and parries
    // interrupt them, even on Impossible.
    const commit=this.level.commit;
    if (!stagger && commit!==null && this.state==='attack' &&
        this.age>=this.attack.wind*commit && this.age<this.attack.wind+this.attack.flight) return;
    this.recoil(stagger?'stagger':'hit');
  }

  planCombo(head) {
    const chance=this.level.combo+this.round*.05;
    this.combo=Math.random()<chance ? [Math.random()<.65?'cross':'jab'] : [];
    if (!this.combo.length) {
      this.chooseAttack(head);
      return;
    }
    while (this.combo.length+1<this.level.maxCombo && Math.random()<chance) {
      const last=this.combo[this.combo.length-1];
      this.combo.push(last==='hook'?'jab':'hook');
    }
    this.chooseAttack(head,'jab');
  }

  get striking() {
    return this.state==='attack' && !this.spent && this.age >= this.attack.wind &&
      this.age <= this.attack.wind+this.attack.flight+.085;
  }

  get guarding() {
    return this.state==='block' || (this.state==='attack' &&
      this.age<this.attack.wind*this.level.guard);
  }

  update(dt, head, active, eyeHeight=head.y) {
    if (!this.ready) return;
    const root=this.root;
    this.clock+=dt;
    this.height=T.MathUtils.damp(this.height,clamp((eyeHeight+.08)/1.74,.63,1.14),2.6,dt);
    const radial=this.radial.set(head.x-root.position.x,0,head.z-root.position.z);
    const range=radial.length();
    if (range>.001) radial.multiplyScalar(1/range);
    else radial.set(Math.sin(root.rotation.y),0,Math.cos(root.rotation.y));
    let forward=0, lateral=0;
    if (active) {
      this.age+=dt;
      if (range<PERSONAL_SPACE && !['retreat','stagger'].includes(this.state)) {
        this.combo=[];
        this.transition('retreat',.52);
      }
      if (this.state==='attack') {
        const {wind,flight,step}=this.attack;
        const phase=(this.age-wind)/flight;
        if (this.age<wind*.58) this.attackAim.lerp(head,1-Math.exp(-dt*10));
        if (phase>-.42 && phase<.75 && range>.85) forward=step/(flight+wind*.3);
        if (phase>1.07) forward=-clamp((GUARD_DISTANCE-range)*4,0,.56);
        if (this.age>=this.duration) {
          if (this.combo.length && range<1.23) this.chooseAttack(head,this.combo.shift());
          else this.transition('retreat',roll(.30,.52)*this.level.rest);
        }
      } else if (this.state==='circle') {
        forward=clamp((range-GUARD_DISTANCE)*3.3,-1.45,1.68);
        lateral=this.direction*(.43+.12*Math.sin(this.clock*2.4));
        if (this.age>=this.duration && range<1.25) {
          if (Math.random()<.19) {
            this.direction*=-1;
            this.transition('slip',roll(.3,.47));
          } else {
            this.planCombo(head);
          }
        }
      } else {
        if (this.state==='retreat') {
          forward=clamp((range-RESET_DISTANCE)*4,-1.42,.85);
          lateral=this.direction*.47;
        }
        if (this.state==='slip') {
          forward=clamp((range-GUARD_DISTANCE)*2,-.4,.65);
          lateral=this.direction*.86;
        }
        if (['stagger','hit'].includes(this.state)) {
          forward=-clamp((RESET_DISTANCE-range)*3.8,0,.78);
        }
        if (this.age>=this.duration) {
          if (this.level.cover && this.state==='hit' && Math.random()<this.level.cover) {
            this.transition('block',roll(.35,.55));
          } else if (this.level.cover && this.state==='block' && range<1.25) {
            this.planCombo(head);
          } else {
            if (Math.random()<.32) this.direction*=-1;
            this.transition('circle',(roll(.40,.88)-.045*this.round)*this.level.rest);
          }
        }
      }
      if (range<PERSONAL_SPACE) forward=-1.65;
    }
    root.position.x=clamp(root.position.x+(radial.x*forward+radial.z*lateral)*dt,MIN_X,MAX_X);
    root.position.z=clamp(root.position.z+(radial.z*forward-radial.x*lateral)*dt,MIN_Z,MAX_Z);
    const angle=Math.atan2(head.x-root.position.x,head.z-root.position.z);
    const delta=Math.atan2(Math.sin(angle-root.rotation.y),Math.cos(angle-root.rotation.y));
    root.rotation.y+=delta*(1-Math.exp(-dt*12));
    root.updateWorldMatrix(true,false);
    this.shadow.position.x=root.position.x;
    this.shadow.position.z=root.position.z;
    const speed=Math.hypot(lateral,forward);
    this.walk+=dt*(3+speed*5);
    this.pose(active,speed);
  }

  pose(active,speed) {
    const state=active ? this.state : 'circle', h=this.height;
    const pulse=Math.sin(this.clock*5.1), phase=this.walk;
    const bounce=pulse*.022-Math.abs(Math.sin(phase))*.022*Math.min(1,speed);
    const lean=state==='slip' ? this.direction*.30 : 0;
    const recoil=['hit','stagger'].includes(state) ?
      Math.sin(Math.PI*clamp(this.age/this.duration,0,1)) : 0;
    const dip=state==='slip' ? .12 : 0;
    let torque=0, extension=0;
    if (state==='attack') {
      const {wind,flight,recover}=this.attack;
      extension=smooth((this.age-wind)/flight)*(1-smooth((this.age-wind-flight)/recover));
      torque=(this.arm===0 ? -1 : 1)*(.54*extension-.28*smooth(this.age/wind)*(1-extension));
    }
    const p=this.parts;
    p.Torso.position.set(lean*.55,1.36*h+bounce-dip,-recoil*.10);
    p.Torso.rotation.set(-recoil*.29,torque,-lean*.51);
    p.Head.position.set(lean,1.73*h+bounce-dip,-recoil*.17+.028*extension);
    p.Head.rotation.set(-recoil*.35,torque*.26,-lean*.45);
    this.root.localToWorld(this.head.copy(p.Head.position));
    this.center.copy(p.Torso.position);
    this.center.y-=.04;
    this.center.z+=.08;
    this.root.localToWorld(this.center);
    const guarding=active && this.guarding;
    for (let i=0;i<2;i++) {
      const arm=this.arms[i], {side,suffix}=arm;
      const shoulder=arm.shoulderLocal.set(side*.365+lean*.55,1.47*h+bounce-dip,side*torque*-.24-recoil*.09);
      // Raise the free glove while winding up a protected punch.
      const raised=guarding && (state==='block' || i!==this.arm);
      const fist=arm.fistLocal.set(side*(raised ? .16 : .25)+lean*.8,
        (raised ? 1.64 : 1.51)*h+bounce+side*pulse*.02-dip,.39-recoil*.13);
      if (state==='attack' && i===this.arm) {
        const wind=smooth(this.age/this.attack.wind)*(1-extension);
        const hook=this.lastAttack==='hook';
        fist.x+=side*wind*(hook ? .26 : .09);
        fist.z-=wind*(hook ? .16 : .22);
        fist.y-=wind*(hook ? .025 : .12);
        const aim=this.root.worldToLocal(arm.aim.copy(this.attackAim));
        if (hook) aim.x+=side*.38*(1-extension);
        aim.y=clamp(aim.y,shoulder.y-.29,shoulder.y+.38);
        aim.z=clamp(aim.z,.38,.84);
        fist.lerp(aim,extension);
      }
      const elbow=arm.elbowLocal.copy(shoulder).lerp(fist,.51);
      elbow.x+=side*(.13-.11*extension);
      elbow.y-=.24-.19*extension;
      p['Upper'+suffix].position.copy(shoulder);
      p['Upper'+suffix].quaternion.setFromUnitVectors(DOWN,arm.aim.subVectors(elbow,shoulder).normalize());
      p['Fore'+suffix].position.copy(elbow);
      p['Fore'+suffix].quaternion.setFromUnitVectors(DOWN,arm.aim.subVectors(fist,elbow).normalize());
      const glove=p['Fist'+suffix];
      glove.position.copy(fist);
      glove.rotation.set(-.16*(1-extension),side*.19-torque*.35,side*.16);
      arm.previous.copy(arm.hand);
      arm.oldElbow.copy(arm.elbow);
      this.root.localToWorld(arm.hand.copy(fist));
      this.root.localToWorld(arm.elbow.copy(elbow));
      const stride=Math.sin(phase+i*Math.PI)*Math.min(.17,speed*.12);
      const lift=Math.max(0,Math.sin(phase+i*Math.PI))*Math.min(.115,speed*.095);
      p['Thigh'+suffix].position.set(side*.19,.99*h-dip,0);
      p['Thigh'+suffix].rotation.x=-stride*.95;
      p['Shin'+suffix].position.set(side*.22,.53*h+lift*.48,stride*.48);
      p['Shin'+suffix].rotation.x=-stride*.95;
      p['Foot'+suffix].position.set(side*.245,.087+lift,stride+side*.08);
      p['Foot'+suffix].rotation.y=side*.18;
    }
  }
}

