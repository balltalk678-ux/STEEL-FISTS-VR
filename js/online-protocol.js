// A small, closed protocol. Never deserialize arbitrary objects or HTML from a peer.
export const MODES=['duel','rush','signal'];
export const PHASES=['lobby','count','play','done'];
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function code(length=8) {
  const bytes=crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes,n=>ALPHABET[n&31]).join('');
}
export function validCode(value,length=8) {
  return typeof value==='string' && value.length===length && [...value].every(c=>ALPHABET.includes(c));
}
const num=(n,min,max)=>Number.isFinite(n) && n>=min && n<=max;
const int=(n,min=0,max=2147483647)=>Number.isInteger(n) && num(n,min,max);
const time=n=>num(n,0,1e12);
const height=h=>num(h,.75,2.35);

function transform(v,hand) {
  if (!Array.isArray(v) || v.length!==7 || !v.every(Number.isFinite)) return false;
  const [x,y,z,qx,qy,qz,qw]=v;
  return num(x,hand?-4.5:-2.71,hand?4.5:2.71) && num(z,hand?-5.5:-3.65,hand?3.5:1.77) &&
    num(y,hand?-.65:.15,hand?4:2.85) && num(qx*qx+qy*qy+qz*qz+qw*qw,.97,1.03);
}

export function validPose(m) {
  if (m.length!==7 || !int(m[1]) || !int(m[2]) || !int(m[3],0,15) || !transform(m[4],false)) return false;
  for (let i=0;i<2;i++) {
    const hand=m[5+i];
    if (!(m[3]&(1<<i))) {
      if (hand!==null) return false;
    } else if (!transform(hand,true) ||
        Math.hypot(hand[0]-m[4][0],hand[1]-m[4][1],hand[2]-m[4][2])>1.85) return false;
  }
  return true;
}

export function validMessage(m,asHost) {
  if (!Array.isArray(m)) return false;
  switch(m[0]) {
    case 'hello': return asHost && m.length===2 && validCode(m[1],24);
    case 'welcome': case 'full': return !asHost && m.length===1;
    case 'bye': return m.length===1;
    case 'ping': return m.length===2 && time(m[1]);
    case 'pong': return m.length===3 && time(m[1]) && time(m[2]);
    case 'pose': return validPose(m);
    case 'ready': return asHost && m.length===4 && int(m[1]) && typeof m[2]==='boolean' && height(m[3]);
    case 'lobby': return asHost && m.length===2 && int(m[1]);
    case 'impact': return !asHost && m.length===4 && int(m[1]) && int(m[2],0,1) &&
      ['head','body','block','pad'].includes(m[3]);
    case 'state':
      return !asHost && m.length===13 && int(m[1]) && PHASES.includes(m[2]) && MODES.includes(m[3]) &&
        int(m[4],0,3) && time(m[5]) && int(m[6],1,999999) &&
        int(m[7],0,100) && int(m[8],0,100) && int(m[9],-1,49) && int(m[10],-1,49) &&
        height(m[11]) && height(m[12]);
    default: return false;
  }
}

// Token buckets tolerate a few bunched frames without accepting a flood.
export class Budget {
  constructor(rate,capacity) {
    this.rate=rate;
    this.capacity=this.left=capacity;
    this.last=performance.now();
  }
  take() {
    const now=performance.now();
    this.left=Math.min(this.capacity,this.left+(now-this.last)*this.rate/1000);
    this.last=now;
    if (this.left<1) return false;
    this.left--;
    return true;
  }
}
