import {buildArena} from './arena.js';
import {Robot} from './robot.js';
import {Input} from './input.js';
import {Feedback} from './feedback.js';
import {DEFAULT_SPEED,MAX_SPEED} from './locomotion.js';
import {TargetDiagnostics} from './target-diagnostics.js';
import {installGloveArt} from './glove-art.js';
import {DifficultyMenu} from './difficulty.js';
import {Walkout} from './walkout.js';
import {Multiplayer} from './multiplayer.js';
import {VRMenu} from './vr-menu.js';

const T=AFRAME.THREE;
const $=id=>document.getElementById(id);
const ROUND_TIME=45;
const zero=new T.Vector3(), segment=new T.Vector3(), offset=new T.Vector3(), start=new T.Vector3(), end=new T.Vector3();
const chestLeft=new T.Vector3(), chestRight=new T.Vector3();

function touchesTorso(hand,robot) {
  if (hand.collider.touches(robot.center,robot.center,.25,true)) return true;
  // Include the wide chest plates when a punch lands off-centre.
  const torso=robot.parts.Torso;
  torso.localToWorld(chestLeft.set(-.185,.025,.055));
  torso.localToWorld(chestRight.set(.185,.025,.055));
  return hand.collider.touches(chestLeft,chestRight,.18);
}

function segmentDistanceSq(point,a,b) {
  segment.subVectors(b,a);
  const length=segment.lengthSq();
  offset.subVectors(point,a);
  const along=length ? T.MathUtils.clamp(offset.dot(segment)/length,0,1) : 0;
  return offset.addScaledVector(segment,-along).lengthSq();
}

AFRAME.registerComponent('steel-fists',{
  init() {
    const scene=this.el;
    this.mode='ready';
    this.round=1;
    this.time=ROUND_TIME;
    this.health=[100,100];
    this.wins=[0,0];
    this.message='';
    this.notice=0;
    this.arena=buildArena(scene.object3D);
    this.robot=new Robot($('robot'),this.arena.shadow);
    this.feedback=new Feedback(scene.object3D);
    this.walkout=new Walkout(scene.object3D,this.arena,this.feedback);
    this.input=new Input($('player-rig').object3D,$('view').object3D,()=>this.start());
    this.difficulty=new DifficultyMenu($('levels'));
    this.online=new Multiplayer(this);
    this.vrMenu=new VRMenu(this);
    $('equipment').addEventListener('model-loaded',event=>{
      installGloveArt(this.input.hands,event.detail.model);
    });
    const settings=$('settings');
    window.addEventListener('pointerdown',event=>{
      if (!settings.contains(event.target)) settings.open=false;
    });
    window.addEventListener('keydown',event=>{
      if (event.key==='Escape') settings.open=false;
      if (this.mode!=='walkout' || this.input.xr || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code==='Space' && !event.repeat) this.skipWalkout();
      if (['KeyW','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(event.code)) {
        event.preventDefault();
        this.walkout.keys.add(event.code);
      }
    });
    window.addEventListener('keyup',event=>this.walkout.keys.delete(event.code));
    window.addEventListener('blur',()=>this.walkout.keys.clear());
    $('skip').addEventListener('click',()=>this.skipWalkout());
    const advance=$('advance');
    advance.addEventListener('pointerdown',event=>{
      advance.setPointerCapture(event.pointerId);
      this.walkout.keys.add('KeyW');
    });
    advance.addEventListener('lostpointercapture',()=>this.walkout.keys.delete('KeyW'));
    const diagnosticOption=$('target-diagnostics');
    const debug=$('glove-debug');
    const updateDebug=()=>{
      for (const hand of this.input.hands) hand.collider.showDebug(debug.checked,scene.object3D);
    };
    debug.addEventListener('change',updateDebug);
    updateDebug();
    const speed=$('vr-speed');
    const setSpeed=value=>{
      const amount=T.MathUtils.clamp(value,0,MAX_SPEED);
      this.input.locomotion.speed=amount;
      speed.value=amount;
      $('vr-speed-label').value=amount===0 ? 'Stationary' : amount.toFixed(1)+' m/s';
    };
    let storedSpeed=DEFAULT_SPEED;
    try {
      const stored=localStorage.getItem('steel-fists-vr-speed');
      if (stored!==null && Number.isFinite(Number(stored))) storedSpeed=Number(stored);
    } catch {}
    setSpeed(storedSpeed);
    speed.addEventListener('input',()=>{
      setSpeed(speed.valueAsNumber);
      try { localStorage.setItem('steel-fists-vr-speed',speed.value); } catch {}
    });
    const load=event=>{
      try {
        event.detail.model.traverse(part=>{
          const material=part.material;
          if (material?.name==='Flux | amber emitters') {
            material.color.setHex(0x351200);
            material.emissive.setHex(0xff7808);
            material.emissiveIntensity=2.5;
          }
        });
        this.robot.load(event.detail.model);
        $('start').disabled=false;
        $('multiplayer').disabled=false;
        $('start').textContent='Start fight';
        $('enter-vr').disabled=false;
      } catch (error) {
        this.loadError(error.message);
      }
    };
    $('robot').addEventListener('model-loaded',load);
    $('robot').addEventListener('model-error',()=>this.loadError('The FLUX-09 model could not load. Serve the project over HTTP or HTTPS.'));
    $('start').addEventListener('click',()=>this.start());
    $('enter-vr').addEventListener('click',async()=>{
      this.feedback.unlock();
      try {
        if (!navigator.xr || !await navigator.xr.isSessionSupported('immersive-vr')) {
          $('vr-message').textContent='Immersive VR needs a compatible headset browser and an HTTPS page.';
          if (this.mode==='fight') this.title('VR needs a headset and HTTPS',2.5);
          return;
        }
        await scene.enterVR();
      } catch (error) {
        $('vr-message').textContent='Could not enter VR. '+error.message;
        if (this.mode==='fight') this.title('Could not enter VR',2.5);
      }
    });
    scene.addEventListener('enter-vr',()=>{
      const session=scene.renderer.xr.getSession();
      if (!session) return;
      this.input.setXR(session);
      this.vrMenu.reset();
      this.feedback.lastHud={};
      if (this.online.active) this.online.sessionChanged();
      if (!this.online.active && diagnosticOption.checked && ['ready','done'].includes(this.mode)) {
        this.diagnostics=new TargetDiagnostics(scene.object3D,this.input,this.robot);
      }
      this.syncMenu();
    });
    scene.addEventListener('exit-vr',()=>{
      if (this.diagnostics) {
        this.diagnostics.dispose();
        this.diagnostics=null;
        diagnosticOption.checked=false;
        updateDebug();
      }
      this.input.setXR(null);
      this.vrMenu.reset();
      this.feedback.lastHud={};
      if (this.online.active) this.online.sessionChanged();
      if (this.mode==='walkout') this.skipWalkout();
      this.syncMenu();
    });
  },

  loadError(message) {
    $('description').textContent=message;
    $('start').textContent='Arena unavailable';
  },

  syncMenu() {
    $('menu').hidden=this.input.xr || !['ready','done'].includes(this.mode);
    $('diagnostic-option').hidden=$('menu').hidden;
    $('hud').classList.toggle('menu-open',!$('menu').hidden);
    $('walkout').hidden=this.mode!=='walkout';
    $('hud').classList.toggle('walking',this.mode==='walkout');
    $('settings').open=false;
    if ($('menu').hidden && this.portrait) {
      this.el.camera.fov=this.portrait.fov;
      this.el.camera.clearViewOffset();
      this.input.camera.rotation.set(0,0,0);
      this.input.camera.position.copy(this.input.head);
      this.portrait=null;
    }
  },

  // The title screen uses an off-centre view of the live boxer. Combat and
  // headset sessions use the standard A-Frame projection and tracked pose.
  framePortrait() {
    const camera=this.el.camera, view=this.input.camera;
    const width=window.innerWidth, height=window.innerHeight;
    const narrow=width<=600;
    if (!this.portrait || this.portrait.width!==width || this.portrait.height!==height) {
      this.portrait={width,height,fov:this.portrait?.fov ?? camera.fov};
      camera.fov=narrow ? 67 : 47;
      camera.setViewOffset(width,height,width*(narrow ? -.065 : -.205),height*(narrow ? .18 : 0),width,height);
    }
    const body=this.robot.root;
    const distance=narrow ? 1.78 : 1.56;
    view.position.set(.32,1.29,distance);
    body.localToWorld(view.position);
    view.rotation.set(.055,body.rotation.y+Math.atan2(.32,distance),0,'YXZ');
    // Pose the title portrait after the idle animation, outside active rounds.
    const {Head,FistR}=this.robot.parts;
    Head.rotation.set(.06,.14,-.065);
    FistR.position.y-=.065;
    for (const hand of this.input.hands) hand.root.visible=false;
  },

  start() {
    if (this.input.xr && this.vrMenu.visible && !this.diagnostics && this.robot.ready) {
      this.feedback.unlock();
      this.vrMenu.select();
      return;
    }
    if (this.online.opened || this.diagnostics || !this.robot.ready || !['ready','done'].includes(this.mode)) return;
    this.feedback.unlock();
    this.robot.level=this.difficulty.selected;
    this.round=1;
    this.wins=[0,0];
    this.totals=[0,0];
    this.mode='walkout';
    this.message='';
    this.walkout.start(this.input,this.robot);
    this.syncMenu();
  },

  skipWalkout() {
    if (this.mode==='walkout') this.enterRing(true);
  },

  enterRing(skipped) {
    const seconds=this.walkout.finish(this.input,this.robot,skipped);
    this.beginRound();
    this.breakTime=seconds;
    this.title(skipped ? '3' : 'ROUND 1',1.2);
    this.walkout.count(0,seconds);
  },

  beginRound() {
    this.health=[100,100];
    this.time=ROUND_TIME;
    const {input}=this;
    this.robot.reset(this.round,input.roomReady ? input.head : null,input.locomotion.forward);
    this.robotGrace=0;
    this.playerGrace=0;
    this.chain=0;
    this.mode='intro';
    this.breakTime=2.4;
    this.title('ROUND '+this.round,3);
    this.syncMenu();
  },

  title(message, seconds=1) {
    this.message=message;
    this.notice=seconds;
  },

  endRound() {
    const [player,robot]=this.health;
    this.totals[0]+=player;
    this.totals[1]+=robot;
    if (player!==robot) this.wins[Number(robot>player)]++;
    this.feedback.play('bell');
    if (this.round===3 || Math.max(...this.wins)===2) {
      const result=this.wins[0]-this.wins[1] || this.totals[0]-this.totals[1];
      const title=result>0?'VICTORY':result<0?'DEFEAT':'DRAW';
      this.mode='done';
      this.title(title,Infinity);
      $('title').textContent=title;
      $('description').textContent='Rounds won   '+this.wins[0]+' – '+this.wins[1];
      $('start').textContent='Rematch';
      $('vr-message').textContent='';
      this.syncMenu();
      if (result>0) this.feedback.play('win');
    } else {
      this.mode='break';
      this.breakTime=3.1;
      this.title(player>robot?'ROUND WON':robot>player?'ROUND LOST':'ROUND DRAWN',3.3);
    }
  },

  incoming() {
    const robot=this.robot;
    if (!robot.striking) return;
    const arm=robot.arms[robot.arm];
    const head=this.input.head;
    const threat=segmentDistanceSq(head,arm.previous,arm.hand)<.238**2;
    for (const hand of this.input.hands) {
      if (!hand.active) continue;
      let gloveContact,armContact;
      if (this.input.xr) {
        gloveContact=hand.collider.touches(arm.previous,arm.hand,.135,true);
        armContact=hand.collider.touches(arm.elbow,arm.hand,.10) ||
          hand.collider.touches(arm.oldElbow,arm.previous,.10);
      } else {
        start.subVectors(arm.previous,hand.previous);
        end.subVectors(arm.hand,hand.position);
        gloveContact=segmentDistanceSq(zero,start,end)<.22**2;
        armContact=segmentDistanceSq(hand.position,arm.elbow,arm.hand)<.18**2 ||
          segmentDistanceSq(hand.position,arm.oldElbow,arm.previous)<.16**2;
      }
      const nearGuard=hand.position.distanceToSquared(head)<(this.input.xr ? .57 : .51)**2;
      const desktopGuard=!this.input.xr && this.input.keys.has('Space') && threat;
      const parry=(gloveContact || armContact) && hand.velocity.lengthSq()>(this.input.xr ? .40**2 : 3.1) &&
        hand.velocity.dot(arm.aim.subVectors(arm.hand,arm.previous))<0;
      const block=desktopGuard || ((gloveContact || armContact) && (nearGuard || parry));
      if (block) {
        robot.spent=true;
        if (parry) robot.recoil('hit');
        this.feedback.burst(hand.position,0x69ffe7,7);
        this.feedback.play('block');
        this.input.buzz(hand,.4);
        this.title(parry?'PARRIED':'BLOCKED',.80);
        return;
      }
    }
    if (threat && this.playerGrace<=0) {
      robot.spent=true;
      this.playerGrace=.24;
      this.health[0]=Math.max(0,this.health[0]-robot.attack.damage);
      this.feedback.play('hurt');
      for (const hand of this.input.hands) this.input.buzz(hand,.49);
      this.title('HIT  −'+robot.attack.damage,.72);
    }
  },

  outgoing() {
    if (this.robotGrace>0) return;
    const robot=this.robot;
    const {xr}=this.input;
    for (const hand of this.input.hands) {
      if (!hand.active || hand.spent) continue;
      const speed=hand.velocity.length();
      const punching=xr ? speed>.30 : hand.age<=.17;
      if (!punching) continue;
      const headshot=xr ? hand.collider.touches(robot.head,robot.head,.185,true) :
        segmentDistanceSq(robot.head,hand.previous,hand.position)<.222**2;
      const bodyshot=xr ? !headshot && touchesTorso(hand,robot) :
        segmentDistanceSq(robot.center,hand.previous,hand.position)<.322**2;
      if (!headshot && !bodyshot) {
        if (!xr && hand.age<.055) robot.threaten();
        continue;
      }
      const aim=offset.subVectors(xr && headshot ? robot.head : robot.center,hand.previous);
      if (hand.velocity.dot(aim)<0) continue;
      hand.spent=true;
      this.robotGrace=.13;
      if (robot.guarding) {
        this.feedback.play('block');
        this.input.buzz(hand,.28);
        this.feedback.burst(hand.position,0x72e7ff,5);
        this.title('FLUX BLOCKED',.72);
        return;
      }
      const damage=Math.round((headshot?14:11)+T.MathUtils.clamp(speed-2,0,5)*.8);
      this.health[1]=Math.max(0,this.health[1]-damage);
      this.chain++;
      const stagger=this.chain%robot.level.stagger===0;
      robot.takeHit(stagger);
      this.feedback.play('hit');
      this.input.buzz(hand,stagger?.84:.57);
      this.feedback.burst(hand.position,0xffb355,stagger?13:8);
      this.title(stagger?'STAGGERED':headshot?'CLEAN HIT':'BODY SHOT',.84);
      return;
    }
  },

  tick(time,delta) {
    if (!this.robot.ready || !this.el.renderer || delta<=0) return;
    const dt=Math.min(delta/1000,.065);
    this.arena.update(time*.001);
    if (this.online.active) {
      this.online.tick(dt);
      return;
    }
    if (this.diagnostics) {
      this.diagnostics.update(dt,this.el.renderer.xr);
      return;
    }
    const {input,robot}=this;
    const walking=this.mode==='walkout';
    input.update(dt,this.el.renderer.xr,robot,this.mode==='fight',walking ? this.walkout : null);
    if (walking) {
      if (!input.xr || input.roomReady) {
        const result=this.walkout.update(dt,input,robot);
        if (result) this.enterRing(result==='skip');
      }
      this.feedback.update(dt,this,input);
      return;
    }
    if (input.xr && input.roomReady && (this.mode==='ready' || this.mode==='done')) {
      const wasSolo=this.vrMenu.page==='solo';
      this.vrMenu.update(input.sources[1]);
      if (wasSolo && this.vrMenu.page==='solo') this.difficulty.updateStick(input.sources[1]);
    }
    if (!input.xr || input.roomReady) {
      this.notice-=dt;
      if (this.notice<=0) this.message='';
      if (this.mode==='intro' || this.mode==='break') {
        this.breakTime-=dt;
        if (this.walkout.countdown) {
          const number=this.walkout.count(dt,this.breakTime);
          if (number) this.title(String(number),1.15);
        }
        if (this.breakTime<=0) {
          if (this.mode==='break') {
            this.round++;
            this.beginRound();
          } else {
            this.mode='fight';
            this.title('FIGHT',.8);
            this.feedback.play('bell');
          }
        }
      }
      const live=this.mode==='fight';
      this.robotGrace-=dt;
      this.playerGrace-=dt;
      robot.update(dt,input.head,live,input.locomotion.eyeHeight ?? input.head.y);
      if (!input.xr && !$('menu').hidden) this.framePortrait();
      if (live) {
        this.time=Math.max(0,this.time-dt);
        this.incoming();
        if (this.health[0]>0) this.outgoing();
        if (this.time===0 || this.health.some(value=>value===0)) this.endRound();
      }
    }
    this.feedback.update(dt,this,input);
  }
});

