import {pad} from './online-arcade.js';

const T=AFRAME.THREE;
const v=()=>new T.Vector3();
const part=()=>({active:false,position:v(),quaternion:new T.Quaternion(),previous:v(),spent:false});
const halfTurn=new T.Quaternion(0,1,0,0);
export const mirror=p=>p.set(-p.x,p.y,-1.88-p.z);
const scratch=new T.Quaternion();

function pack(p,q) {
  return [p.x,p.y,p.z,q.x,q.y,q.z,q.w].map(n=>Math.round(n*10000)/10000);
}

export function sample(input,version,seq) {
  const {head,hands}=input;
  const mask=Number(hands[0].active)+2*Number(hands[1].active)+(input.xr?8:input.keys.has('Space')?4:0);
  const rotation=input.xr ? input.viewerRotation : input.camera.quaternion;
  return ['pose',version,seq,mask,pack(head,rotation),
    ...hands.map(h=>h.active ? pack(h.position,h.root.getWorldQuaternion(scratch)):null)];
}

// Always retain the raw striker's coordinates for the referee. Only the
// avatar is reflected into the viewer's corner and visually interpolated.
export class Pose {
  constructor() {
    this.head=part();
    this.hands=[part(),part()];
    this.parts=[this.head,...this.hands];
    this.reset();
  }
  reset() {
    this.seq=-1;
    this.time=-Infinity;
    this.block=false;
    for (const p of this.parts) p.active=false;
  }
  read(packet,at,reflect=false) {
    if (packet[2]<=this.seq) return false;
    this.seq=packet[2];
    this.interval=at-this.time;
    this.time=at;
    this.block=(packet[3]&12)===4;
    for(let i=0;i<3;i++) {
      const p=this.parts[i],a=packet[4+i];
      if (!a) { p.active=false; continue; }
      p.previous.copy(p.position);
      p.position.fromArray(a);
      scratch.fromArray(a,3).normalize();
      if (reflect) {
        mirror(p.position);
        scratch.premultiply(halfTurn);
      }
      // A snap turn moves both gloves around the head in one sample.
      // Never interpret that discontinuity as a sweeping punch.
      if (i===0) this.turn=p.active && Math.abs(p.quaternion.dot(scratch))<.978;
      p.quaternion.copy(scratch);
      if (!p.active || this.interval>240) {
        p.previous.copy(p.position);
        p.spent=false;
      }
      p.active=true;
    }
    return true;
  }
}

const motion=v(),toward=v(),near=v(),target=v(),guard=v(),relative=v();
function touches(hand,p,radius) {
  toward.subVectors(p,hand.previous);
  if (motion.dot(toward)<=0) return false;
  const t=Math.min(1,motion.dot(toward)/motion.lengthSq());
  return near.copy(hand.previous).addScaledVector(motion,t).distanceToSquared(p)<=radius**2;
}

function defended(hand,other) {
  let up=0;
  for (const h of other.hands) {
    if (!h.active || h.position.y<other.head.position.y-.28 ||
        h.position.distanceToSquared(other.head.position)>.57**2) continue;
    up++;
    if (touches(hand,mirror(guard.copy(h.position)),.288)) return true;
  }
  return other.block && up===2;
}

// Host only. Infer contact from successive validated poses, never a remote
// score or claimed hit. Suppress teleports, camera snaps and sustained contact.
export class Referee {
  constructor() {
    this.players=[new Pose(),new Pose()];
    this.next=[0,0];
  }
  reset() {
    for (const p of this.players) p.reset();
    this.next.fill(0);
  }
  strike(side,state,at,lag) {
    const p=this.players[side],other=this.players[1-side];
    const duel=state.game==='duel';
    if (p.interval>240 || p.turn || at-other.time>500 || at<this.next[side]) return;
    const elapsed=(at-state.start-lag)/1000;
    if (elapsed<0 || elapsed>=45) return;
    const cue=duel?null:pad(state.game,elapsed,state.seed,state.height[side]);
    const seconds=T.MathUtils.clamp(p.interval,24,120)/1000;
    for(const hand of p.hands) {
      if (!hand.active) continue;
      motion.subVectors(hand.position,hand.previous);
      relative.subVectors(p.head.position,p.head.previous).sub(motion);
      const speed=relative.length()/seconds;
      if (speed<.15 || hand.position.distanceToSquared(p.head.position)<hand.previous.distanceToSquared(p.head.previous)-.001) hand.spent=false;
      if (hand.spent || speed<.30 || speed>16 || motion.lengthSq()>.72**2) continue;
      let outcome;
      if (duel) {
        mirror(target.copy(other.head.position));
        const head=touches(hand,target,.333);
        target.y=Math.max(.57,target.y-.36);
        if (!head && !touches(hand,target,.393)) continue;
        outcome=defended(hand,other)?'block':head?'head':'body';
        if (outcome!=='block') state.score[1-side]=Math.max(0,state.score[1-side]-(head?14:11));
      } else {
        if (!cue || cue.id<=state.last[side] || !touches(hand,target.copy(cue),cue.radius+.148)) continue;
        state.last[side]=cue.id;
        state.score[side]+=cue.points;
        outcome='pad';
      }
      hand.spent=true;
      this.next[side]=at+215;
      return outcome;
    }
  }
}
