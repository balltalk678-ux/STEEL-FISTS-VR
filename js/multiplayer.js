import {PrivateRoom} from './peer-room.js';
import {MODES,validCode,validPose} from './online-protocol.js';
import {Referee,Pose,sample} from './online-referee.js';
import {OnlineAvatar} from './online-avatar.js';
import {ArcadeBoards,aim} from './online-arcade.js';
import {OnlineUI} from './online-ui.js';

const T=AFRAME.THREE;
const now=()=>performance.now();
const ROUND=45000;
const clamp=T.MathUtils.clamp;

function lobby(version=0,game='duel') {
  return {version,phase:'lobby',game,ready:0,start:0,seed:1,
    score:game==='duel'?[100,100]:[0,0],last:[-1,-1],height:[1.67,1.67]};
}

// Both clients look down their local -Z axis. The middle of the shared ring
// is z=-.94. Keep a little space between players when both walk forward.
class Corner {
  constructor() {
    this.online=true;
    this.keys=new Set();
    this.pos=new T.Vector3();
    this.reset(false);
  }
  reset(duel) {
    this.entering=true;
    this.width=duel?2.27:.42;
    this.pad=duel?-.565:.36;
    this.startZ=duel?1.45:.6;
    this.pos.set(0,0,duel?-.43:.48);
    this.keys.clear();
  }
  place({rig,offset,velocity}) {
    rig.position.copy(this.pos).sub(offset);
    rig.position.y=0;
    velocity.set(0,0,0);
    this.entering=false;
  }
  desktop(dt,{head,keys,lean,camera}) {
    this.entering=false;
    const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    lean.x=T.MathUtils.damp(lean.x,x*.34,16,dt);
    lean.y=T.MathUtils.damp(lean.y,keys.has('KeyS')?-.38:0,16,dt);
    const dx=Number(this.keys.has('ArrowRight'))-Number(this.keys.has('ArrowLeft'));
    const dz=Number(this.keys.has('ArrowDown'))-Number(this.keys.has('ArrowUp'));
    this.pos.x=clamp(this.pos.x+dx*dt,-this.width,this.width);
    this.pos.z=clamp(this.pos.z+dz*dt,this.pad,this.startZ);
    head.copy(this.pos).add(lean);
    head.y+=1.67;
    camera.position.copy(head);
    camera.rotation.set(0,0,-lean.x*.26);
  }
}

export class Multiplayer {
  constructor(game) {
    this.game=game;
    this.room=new PrivateRoom(up=>this.link(up),packet=>this.receive(packet));
    this.state=lobby();
    this.remote=new Pose();
    this.corner=new Corner();
    this.ref=new Referee();
    this.target={head:new T.Vector3(),center:new T.Vector3()};
    this.ui=new OnlineUI(this);
    this.active=this.opened=false;
    window.addEventListener('pagehide',()=>{if(this.active)this.leave();});
    window.addEventListener('keydown',e=>{
      if (!this.opened || game.input.xr) return;
      if (e.code==='Escape') this.leave();
      if (!this.active || !e.code.startsWith('Arrow')) return;
      e.preventDefault();
      this.corner.keys.add(e.code);
    });
    window.addEventListener('keyup',e=>this.corner.keys.delete(e.code));
    window.addEventListener('blur',()=>this.corner.keys.clear());
  }

  openMenu(message='') {
    this.opened=true;
    this.ui.menu(message);
  }

  connect(invite='') {
    if (this.active || !this.game.robot.ready || !this.opened) return;
    if (invite && !validCode(invite)) return this.ui.error('Enter the eight letters or numbers from the host.');
    const g=this.game;
    this.active=true;
    this.previous=g.mode;
    g.mode='online';
    g.feedback.unlock();
    g.syncMenu();
    this.ui.enter();
    this.avatar??=new OnlineAvatar(g.el.object3D,g.robot,g.input.hands);
    g.robot.root.visible=g.robot.shadow.visible=false;
    this.me=invite?1:0;
    this.seq=0;
    this.state=lobby();
    this.sync=false;
    this.reset();
    this.room.open(invite);
  }

  reset() {
    const {input}=this.game;
    this.ref.reset();
    this.remote.reset();
    this.corner.reset(this.state.game==='duel' && this.state.phase!=='lobby');
    input.clear();
    input.lean.set(0,0,0);
    input.locomotion.reset();
    this.cue='';
    this.previousCount=null;
    this.nextSend=this.nextState=0;
    this.avatar.hide();
    this.boards?.hide();
  }

  leave(message='') {
    const {game:g}=this;
    this.opened=false;
    if (this.active) {
      this.active=false;
      if (this.room.active) this.room.close();
      this.avatar.hide();
      this.boards?.hide();
      g.feedback.lastHud={};
      g.vrMenu?.reset();
      g.feedback.panel.visible=false;
      g.robot.root.visible=g.robot.shadow.visible=true;
      g.input.clear();
      g.input.locomotion.reset();
      g.input.lean.set(0,0,0);
      g.robot.reset(1);
      g.mode=this.previous;
    }
    this.ui.leave();
    g.syncMenu();
    if (message && !g.input.xr) this.openMenu(message);
    else if (message) g.title(message,3);
  }

  link(up) {
    if (!this.active) return;
    if (!this.room.active) {
      // Keep a readable failure state in immersive mode until exit or Y.
      if (this.game.input.xr) {
        this.state=lobby();
        this.reset();
        return;
      }
      return this.leave(this.room.status);
    }
    this.sync=up && this.room.host;
    this.newLobby(this.state.game);
  }

  newLobby(game) {
    this.state=lobby(this.state.version+1,game);
    this.reset();
    this.publish();
  }

  publish() {
    if (!this.room.host || !this.room.online) return;
    const s=this.state;
    this.room.send(['state',s.version,s.phase,s.game,s.ready,s.start,s.seed,...s.score,...s.last,...s.height]);
    this.nextState=now()+900;
  }

  choose(mode) {
    if (this.room.host && this.state.phase==='lobby' && MODES.includes(mode) && mode!==this.state.game)
      this.newLobby(mode);
  }

  returnToLobby() {
    if (!this.room.online || this.state.phase==='lobby') return;
    if (this.room.host) this.newLobby(this.state.game);
    else this.room.send(['lobby',this.state.version]);
  }

  ready() {
    if (!this.canReady) return;
    const input=this.game.input;
    const height=clamp(input.locomotion.eyeHeight??1.67,.75,2.35);
    const value=!(this.state.ready&(1<<this.me));
    if (this.room.host) this.mark(0,value,height);
    else this.room.send(['ready',this.state.version,value,height]);
  }

  get canReady() {
    return this.sync && this.room.online && this.room.rtt!==null && now()-this.remote.time<1000 &&
      ['lobby','done'].includes(this.state.phase);
  }

  mark(side,ready,height) {
    const s=this.state;
    if (s.phase!=='lobby' && s.phase!=='done') return;
    s.height[side]=height;
    s.ready=ready?s.ready|(1<<side):s.ready&~(1<<side);
    if (s.ready===3) {
      this.state={...lobby(s.version+1,s.game),phase:'count',ready:3,height:s.height,
        start:now()+3600,seed:1+Math.floor(Math.random()*999999)};
      this.reset();
    }
    this.publish();
  }

  receive(packet) {
    if (!this.active) return;
    const [type,v,a,b]=packet;
    if (type==='state') {
      if (this.sync && v<this.state.version) return;
      const reset=!this.sync || this.state.version!==v;
      this.sync=true;
      this.state={version:v,phase:a,game:b,ready:packet[4],start:packet[5],seed:packet[6],
        score:packet.slice(7,9),last:packet.slice(9,11),height:packet.slice(11,13)};
      if (reset) this.reset();
      return;
    }
    if (!this.sync || v!==this.state.version) return;
    if (type==='ready') this.mark(1,a,b);
    if (type==='lobby' && this.state.phase!=='lobby') this.newLobby(this.state.game);
    if (type==='impact') this.impact(a,b);
    if (type==='pose' && this.remote.read(packet,now(),true) && this.room.host) this.judge(1,packet);
  }

  judge(side,packet) {
    const at=now(),s=this.state;
    if (!this.ref.players[side].read(packet,at) || s.phase!=='play' || at>=s.start+ROUND) return;
    const hit=this.ref.strike(side,s,at,side?Math.min(140,this.room.rtt*.5):0);
    if (!hit) return;
    this.impact(side,hit);
    this.room.send(['impact',s.version,side,hit]);
    if (s.game==='duel' && s.score.includes(0)) this.finish();
    else this.publish();
  }

  impact(side,kind) {
    const {input,feedback}=this.game;
    const mine=side===this.me;
    const block=kind==='block';
    this.cue=block?(mine?'GUARDED':'BLOCKED'):kind==='pad'?(mine?'ON TARGET':''):mine?(kind==='head'?'CLEAN HIT':'BODY SHOT'):'HIT';
    this.cueUntil=now()+450;
    if (kind==='pad' && !mine) return;
    if (mine && kind!=='pad') this.avatar.impact(block);
    const at=mine?this.target.head:input.head;
    feedback.play(block?'block':mine?'hit':'hurt');
    if (mine) feedback.burst(kind==='body'?this.target.center:at,block?0x62e9ff:0xff8737,7);
    for(const hand of input.hands) input.buzz(hand,block?.28:.44);
  }

  finish() {
    this.state.phase='done';
    this.state.ready=0;
    this.publish();
  }

  controls(input) {
    const [left,right]=input.sources;
    const down=(source,i)=>source?.gamepad?.buttons?.[i]?.pressed===true;
    const mask=Number(down(right,4))+2*Number(down(left,4))+4*Number(down(left,5));
    const press=mask&~(this.held??mask);
    this.held=mask;
    if (press&4) return this.leave();
    if (press&2) this.returnToLobby();
    if (press&1) this.ready();
    const axis=right?.gamepad?.axes?.[3]||0;
    if (Math.abs(axis)<.25) this.centered=true;
    if (this.centered && Math.abs(axis)>.75) {
      this.centered=false;
      this.choose(MODES[(MODES.indexOf(this.state.game)-Math.sign(axis)+3)%3]);
    }
  }

  sessionChanged() {
    this.held=undefined;
    this.corner.reset(this.state.game==='duel' && this.state.phase!=='lobby');
    if (!this.room.active && !this.game.input.xr) this.leave(this.room.status);
  }

  tick(dt) {
    const {input,feedback,el}=this.game;
    const room=this.room,s=this.state,t=now();
    const elapsed=(t+room.offset-s.start)/1000;
    if (s.phase==='count' && elapsed>=0) {
      s.phase='play';
      this.publish();
    }
    if (s.phase==='play' && room.host && elapsed>=45) this.finish();
    const live=s.phase==='play',fight=live || s.phase==='count';
    if (live && room.host && elapsed>4 && this.ref.players.some(p=>t-p.time>4000)) {
      // A suspended headset can leave a connected data channel behind.
      // Stop play instead of letting one player score against a frozen pose.
      this.newLobby(s.game);
      return;
    }
    const arcade=s.game!=='duel';
    const active=room.online && t-this.remote.time<700;
    if (arcade && fight) {
      const p=aim(s.game,elapsed,s.seed,s.height[this.me]);
      this.target.head.copy(p);
      this.target.center.copy(p);
    } else {
      if (active) this.target.head.copy(this.remote.head.position);
      else this.target.head.set(0,1.67,-1.45);
      this.target.center.copy(this.target.head);
      this.target.center.y-=.36;
    }
    input.update(dt,el.renderer.xr,this.target,live && active,this.corner);
    if (input.xr && input.roomReady) this.controls(input);
    if (!this.active || s!==this.state) return;
    this.avatar.update(dt,active?this.remote:null);
    if (arcade && fight) {
      this.boards??=new ArcadeBoards(el.object3D);
      this.boards.update(s.game,elapsed,s.seed,s.height[this.me],s.height[1-this.me],s.last[this.me],s.last[1-this.me]);
    } else this.boards?.hide();

    if (room.online && this.sync && t>=this.nextSend && (!input.xr || input.roomReady)) {
      this.nextSend=t+38;
      const packet=sample(input,s.version,++this.seq);
      if (validPose(packet)) {
        room.send(packet);
        if (room.host) this.judge(0,packet);
      }
    }
    if (room.host && t>=this.nextState && room.online) this.publish();
    const count=s.phase==='count'?Math.ceil(-elapsed):s.phase==='play'?0:null;
    if (count!==this.previousCount) {
      if (count!==null && count<=3) feedback.play(count?'block':'bell');
      if (s.phase==='done') feedback.play(s.score[this.me]>s.score[1-this.me]?'win':'bell');
      this.previousCount=count;
    }
    const message=live && !active?'WAITING':count>0?(count>3?'GET READY':String(count)):live&&elapsed<.65?(arcade?'GO':'FIGHT'):
      live && t<this.cueUntil?this.cue:'';
    feedback.updateSparks(dt);
    this.ui.draw(input,feedback,Math.max(0,Math.min(45,Math.ceil(45-elapsed))),message);
  }
}
