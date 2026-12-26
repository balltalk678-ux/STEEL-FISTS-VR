// Navigation only: use the existing canvas HUD and controller inputs.
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export class VRMenu {
  constructor(game) { this.game=game; this.reset(); }
  reset() { this.page='main'; this.index=0; this.code=Array(8).fill('A'); this.cursor=0; this.neutral=false; this.backHeld=true; }
  get visible() { return this.game.input.xr && !this.game.online.active && ['ready','done'].includes(this.game.mode) && this.page!=='solo'; }
  back() {
    if (this.page==='code') { this.page='online'; this.index=1; }
    else { this.page='main'; this.index=0; }
  }
  select() {
    const g=this.game;
    if (this.page==='main') {
      if (this.index===0) this.page='solo';
      else { this.page='online'; this.index=0; }
    } else if (this.page==='online') {
      if (this.index===2) this.back();
      else if (this.index===1) { this.page='code'; this.cursor=0; }
      else this.connect('');
    } else if (this.page==='code') this.connect(this.code.join(''));
  }
  connect(code) {
    const g=this.game;
    g.online.openMenu();
    g.online.connect(code);
    if (!g.online.active) { g.online.leave(); this.page='online'; }
    else this.reset();
  }
  update(source) {
    if (!source) return;
    const pad=source.gamepad;
    const axes=pad?.axes;
    const i=axes?.length>=4?2:0;
    const x=axes?.[i]||0,y=axes?.[i+1]||0;
    const back=!!pad?.buttons?.[5]?.pressed;
    if (back && !this.backHeld) this.back();
    this.backHeld=back;
    if (Math.max(Math.abs(x),Math.abs(y))<.3) this.neutral=true;
    if (!this.neutral || Math.max(Math.abs(x),Math.abs(y))<.72) return;
    this.neutral=false;
    if (this.page==='code') {
      if (Math.abs(x)>Math.abs(y)) this.cursor=(this.cursor+Math.sign(x)+8)%8;
      else this.code[this.cursor]=alphabet[(alphabet.indexOf(this.code[this.cursor])-Math.sign(y)+alphabet.length)%alphabet.length];
    } else if (this.page==='main' || this.page==='online') {
      const n=this.page==='main'?2:3;
      this.index=(this.index+Math.sign(Math.abs(y)>=Math.abs(x)?y:x)+n)%n;
    }
  }
  draw(feedback) {
    const c=feedback.ctx;
    c.clearRect(0,0,960,280);
    c.fillStyle='#081125f5'; c.fillRect(14,2,932,275);
    c.fillStyle='#32deff'; c.fillRect(14,2,932,5);
    const text=(value,x,y,size,color='#ffffff')=>{c.font='700 '+size+'px Oxanium,sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(value,x,y,880);};
    text(this.page==='main'?'STEEL FISTS VR':this.page==='code'?'ENTER PRIVATE ROOM CODE':'PRIVATE MULTIPLAYER',480,62,42);
    if(this.page==='code') {
      this.code.forEach((ch,i)=>{const x=125+i*101;c.fillStyle=i===this.cursor?'#32deff':'#263852';c.fillRect(x-43,89,86,78);text(ch,x,145,42,i===this.cursor?'#081125':'#ffffff');});
      text('Right stick left/right: character · up/down: change',480,205,25);
      text('Trigger: join · B: back',480,248,29,'#ff9361');
    } else {
      const items=this.page==='main'?['SINGLE PLAYER','MULTIPLAYER']:['CREATE ROOM','JOIN ROOM','BACK'];
      const width=840/items.length;
      items.forEach((label,i)=>{const x=60+i*width;c.fillStyle=i===this.index?'#32deff':'#263852';c.fillRect(x+5,96,width-10,78);text(label,x+width/2,145,29,i===this.index?'#081125':'#ffffff');});
      text('Right stick: select  ·  Trigger: confirm',480,219,30);
      text(this.page==='online'?'Private rooms only · B: back':'Choose a mode',480,252,24,'#ff9361');
    }
    feedback.texture.needsUpdate=true;
  }
  get key() { return [this.page,this.index,this.cursor,this.code.join('')].join('|'); }
}
