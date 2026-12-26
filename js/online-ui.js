const $=id=>document.getElementById('net-'+id);
const hud=document.getElementById('hud');
const labels={duel:'Boxing',rush:'Target Rush',signal:'Signal Strike'};
const guide={
  duel:'Knock out your rival or lead on health after 45 seconds.',
  rush:'Hit each cyan pad once. Most hits in 45 seconds wins.',
  signal:'Wait for GO. Score 3 for a quick hit or 1 for a late hit.'
};
const desktop={
  duel:'J / K punch   ·   Space guard   ·   A / D slip   ·   S duck   ·   Arrows move',
  rush:'J / K punch the lit pad',
  signal:'J / K punch on GO'
};

export class OnlineUI {
  constructor(match) {
    this.match=match;
    document.getElementById('multiplayer').onclick=()=>match.openMenu();
    $('back').onclick=$('leave').onclick=()=>match.leave();
    $('create').onclick=()=>match.connect();
    $('join').onsubmit=event=>{
      event.preventDefault();
      const code=$('code').value.toUpperCase().replace(/[\s-]/g,'');
      if (code.length!==8) return this.error('Enter an eight-character room code.');
      match.connect(code);
    };
    this.buttons=[...$('modes').children];
    for (const b of this.buttons) b.onclick=()=>match.choose(b.dataset.mode);
    $('ready').onclick=()=>match.ready();
    $('enter-vr').onclick=()=>document.getElementById('enter-vr').click();
    $('return').onclick=$('abort').onclick=()=>match.returnToLobby();
    $('copy').onclick=async()=>{
      if (!match.room.code) return;
      try {
        await navigator.clipboard.writeText(match.room.code);
        $('copy').textContent='Copied';
        this.restoreCopy=performance.now()+1100;
      } catch { $('copy').textContent=match.room.code; }
    };
  }
  menu(reason) {
    hud.classList.add('net-choosing');
    $('dialog').hidden=false;
    this.error(reason);
    $('create').focus();
  }
  error(reason) {
    $('error').textContent=reason;
  }
  enter() {
    this.key=null;
    this.restoreCopy=0;
    document.activeElement?.blur();
    hud.classList.remove('net-choosing');
    hud.classList.add('net-playing');
    $('dialog').hidden=true;
    $('live').hidden=false;
  }
  leave() {
    hud.classList.remove('net-choosing','net-playing','net-live-round');
    $('live').hidden=$('dialog').hidden=true;
    $('code').value='';
    $('copy').textContent='';
  }

  draw(input,feedback,clock,message) {
    const {state:s,room:r,me,canReady}=this.match;
    const {xr,roomReady,head,locomotion}=input;
    const plane=feedback.panel;
    plane.visible=xr && roomReady;
    if (plane.visible) {
      const f=locomotion.forward;
      plane.position.copy(head).addScaledVector(f,2.3);
      plane.position.y+=.79;
      plane.rotation.y=Math.atan2(-f.x,-f.z);
    }
    const live=s.phase==='count' || s.phase==='play';
    const done=s.phase==='done';
    const title=labels[s.game];
    const us=s.score[me],them=s.score[1-me];
    const outcome=us===them?'Draw':us>them?'Victory':'Defeat';
    const left=!!(s.ready&(1<<me)),right=!!(s.ready&(1<<(1-me)));
    const ping=r.rtt===null?'':'  ·  '+Math.round(r.rtt)+' ms';
    const status=r.status+ping;
    const code=r.code && (r.peer?.open || r.online)?r.code:'';
    const time='0:'+String(clock).padStart(2,'0');
    const key=[xr,status,code,s.game,s.phase,s.ready,us,them,live?clock:0,message,canReady].join('|');
    if (key===this.key && (!this.restoreCopy || performance.now()<this.restoreCopy)) return;
    this.key=key;
    const mine=left?'Ready':'Not ready',theirs=!r.online?'Waiting':right?'Ready':'Not ready';
    const action=left?'Cancel ready':done?'Rematch':'Ready up';
    const hint=!r.online?(r.secret && r.host?'Connection lost. Holding the seat for 30 seconds.':
      r.host && code?'Share the code privately. Your guest can join in their browser.':'Connecting to your private room…'):
      guide[s.game];
    if (!xr) {
      hud.classList.toggle('net-live-round',live);
      $('status').textContent=status;
      $('status').classList.toggle('connected',r.online);
      $('copy').hidden=!code || live;
      if (!this.restoreCopy || performance.now()>=this.restoreCopy) {
        this.restoreCopy=0;
        $('copy').textContent=code.slice(0,4)+' '+code.slice(4)+'  ⧉';
      }
      $('room').hidden=live;
      $('board').hidden=$('controls').hidden=!live;
      $('cue').textContent=live?message:'';
      if (live) {
        const boxing=s.game==='duel';
        $('clock').textContent=time;
        const bars=$('board').querySelectorAll('progress');
        bars[0].hidden=bars[1].hidden=!boxing;
        bars[0].value=us;
        bars[1].value=them;
        $('local').textContent='You   '+us;
        $('remote').textContent='Rival   '+them;
        $('controls').firstElementChild.textContent=desktop[s.game];
      } else {
        $('us').textContent=(r.host?'You · Host':'You · Guest')+'   /   '+mine;
        $('them').textContent=(r.host?'Guest':'Host')+'   /   '+theirs;
        $('us').classList.toggle('on',left);
        $('them').classList.toggle('on',right);
        $('title').textContent=done?outcome+'   '+us+' – '+them:r.host?'Choose an event':title;
        $('modes').hidden=done || !r.host;
        for (const button of this.buttons) button.setAttribute('aria-pressed',String(button.dataset.mode===s.game));
        $('guide').textContent=done?title+'   /   Both players must agree to a rematch.':hint;
        $('ready').disabled=!canReady;
        $('ready').textContent=action;
        $('return').hidden=!done;
      }
      return;
    }

    // Reuse the existing A-Frame HUD plane. Upload only if text changes.
    const c=feedback.ctx;
    c.clearRect(0,0,960,280);
    const row=(text,y,size,color='#ffffff',heavy=false)=>{
      c.fillStyle=color;
      c.font=heavy?size+'px Anton,sans-serif':'700 '+size+'px Oxanium,sans-serif';
      c.textAlign='center';
      c.fillText(text,480,y,880);
    };
    c.fillStyle='#081125ee';c.fillRect(14,2,932,live?139:275);
    c.fillStyle='#40dcff';c.fillRect(14,2,932,5);
    row((live?title:code)+'   /   '+status,42,26,'#94e9ff');
    if (live) {
      row('YOU  '+us+'      '+time+'      '+them+'  RIVAL',96,46,'#ffffff',true);
      row('X  Return to lobby',129,22,'#afbed5');
      if(message) {
        c.fillStyle='#061123eb';c.fillRect(298,156,364,94);
        row(message,224,54,'#ff783e',true);
      }
    } else {
      row(done?outcome+'  '+us+' – '+them:title,100,49,'#ffffff',true);
      row(hint,142,26);
      row('You  /  '+mine+'       Rival  /  '+theirs,181,26,'#6beafe');
      row((canReady?'A  '+action+'      ':'')+(done?'X  Lobby':r.host?'Right stick up/down  ·  Event':'')+'     Y  Leave',242,29,'#ff9361');
    }
    feedback.texture.needsUpdate=true;
  }
}
