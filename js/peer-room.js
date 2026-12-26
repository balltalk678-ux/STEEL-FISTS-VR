import {Budget,code,validCode,validMessage} from './online-protocol.js';

const LABEL='steel-fists-v1', PREFIX='sfvr1-';
const now=()=>performance.now();
const signalError='Signaling unavailable. Check your connection and retry.';
let loading;
function loadPeer() {
  if (window.Peer) return Promise.resolve();
  if (!loading) loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=new URL('../assets/peerjs.min.js',import.meta.url).href;
    script.onload=resolve;
    script.onerror=()=>{loading=null;reject(new Error('PeerJS failed to load'));};
    document.head.append(script);
  });
  return loading;
}

// PeerServer only brokers the connection. Game packets use the data channel.
// IDs, the reserved seat and the reconnect credential live only in this tab.
export class PrivateRoom {
  constructor(onLink,onMessage) {
    this.onLink=onLink;
    this.onMessage=onMessage;
    this.status='Offline';
    this.online=false;
    this.rtt=null;
    this.offset=0;
    this.active=false;
  }

  async open(invite) {
    if (this.active || (invite && !validCode(invite))) return;
    this.host=!invite;
    this.code=invite || code();
    this.secret=this.host ? null : code(24);
    this.active=true;
    this.seatUntil=this.attempts=this.nextDial=this.nextSignal=0;
    this.registration=0;
    this.firstDial=true;
    this.admissions=new Budget(2,5);
    this.status=this.host?'Creating room…':'Joining room…';
    const generation=this.generation=(this.generation||0)+1;
    try {
      await loadPeer();
      if (!this.active || generation!==this.generation) return;
      this.register();
      this.timer=setInterval(()=>this.check(),400);
    } catch {
      if (generation===this.generation) this.close('Unable to start PeerJS. Reload the page.');
    }
  }

  register() {
    if (!this.active) return;
    this.registration=now()+12500;
    this.nextSignal=0;
    const id=this.host ? PREFIX+this.code : 'sfg1-'+code(16);
    const peer=this.peer=new Peer(id,{secure:true,debug:0,
      config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
    peer.on('open',()=>{
      if (peer!==this.peer) return;
      this.registration=this.nextSignal=0;
      if (this.online) this.status='Connected';
      else if (this.host) this.status=this.secret?'Waiting for rejoin':'Waiting for player';
      else if (!this.link) this.dial();
    });
    peer.on('connection',conn=>{
      if (peer!==this.peer || !this.host || conn.label!==LABEL || conn.serialization!=='raw' ||
          !this.admissions.take()) return conn.close();
      if (this.link) {
        conn.on('error',()=>{});
        conn.on('open',()=>{
          conn.send('["full"]');
          setTimeout(()=>conn.close(),250);
        });
        setTimeout(()=>conn.close(),6000);
        return;
      }
      this.attach(conn);
    });
    peer.on('call',call=>call.close());
    peer.on('disconnected',()=>{
      if (peer!==this.peer) return;
      this.status=this.online?'Connected · signaling offline':'Reconnecting…';
      this.nextSignal=now()+1600;
    });
    peer.on('error',error=>{
      if (peer!==this.peer) return;
      if (error.type==='peer-unavailable' && !this.host) {
        if (this.firstDial) this.close('Room not found. Check the code.');
        else if (!this.online) this.lost();
      } else if (error.type==='unavailable-id' && this.host && this.firstDial) {
        this.close('Room code in use. Create a new room.');
      } else if (['network','socket-error','socket-closed','server-error','disconnected'].includes(error.type)) {
        this.nextSignal=now()+1500;
        if (!this.online) this.status='Reconnecting…';
      } else if (!this.online) this.lost();
    });
  }

  dial() {
    if (!this.active || this.host || this.link || this.peer.disconnected || this.peer.destroyed) return;
    this.nextDial=0;
    this.status=this.firstDial?'Connecting…':'Reconnecting…';
    const conn=this.peer.connect(PREFIX+this.code,{label:LABEL,serialization:'raw',reliable:true});
    if (conn) this.attach(conn);
    else this.lost();
  }

  attach(conn) {
    this.link=conn;
    this.lastRx=now();
    // A busy host can send both an impact and a score update for each
    // fighter's hits. A guest only sends lobby actions and clock sync.
    const total=new Budget(55,80);
    const controls=this.host ? new Budget(10,16) : new Budget(26,38);
    let strikes=0;
    conn.on('close',()=>{if (conn===this.link) this.lost();});
    conn.on('error',()=>{if (conn===this.link) this.lost();});
    conn.on('open',()=>{
      if (conn===this.link && !this.host) this.send(['hello',this.secret]);
    });
    conn.on('data',raw=>{
      if (conn!==this.link) return;
      if (typeof raw!=='string' || raw.length>768 || !total.take()) {
        if (++strikes>=8) this.lost();
        return;
      }
      let m;
      try { m=JSON.parse(raw); } catch {}
      if (!validMessage(m,this.host) || (m[0]!=='pose' && !controls.take())) {
        if (++strikes>=8) this.lost();
        return;
      }
      const [type,a,b]=m;
      if (!this.online) {
        if (this.host && type==='hello') {
          if (this.secret && this.secret!==a && now()<this.seatUntil) {
            this.send(['full']);
            return;
          }
          this.secret=a;
          this.send(['welcome']);
        } else if (!this.host && type==='full') {
          this.close('Room full. Only two players can join.');
          return;
        } else if (this.host || type!=='welcome') return;
        this.online=true;
        this.firstDial=false;
        this.attempts=0;
        this.rtt=null;
        this.offset=0;
        this.status='Connected';
        this.lastRx=now();
        this.ping();
        this.onLink(true);
        return;
      }
      this.lastRx=now();
      if (type==='ping') this.send(['pong',a,now()]);
      else if (type==='pong' && a===this.sent) {
        const delay=now()-a;
        if (delay<0 || delay>4000) return;
        this.sent=null;
        const midpoint=a+delay/2;
        const alpha=this.rtt===null ? 1 : .25;
        this.rtt=(this.rtt??0)*(1-alpha)+delay*alpha;
        if (!this.host) this.offset+=(b-midpoint-this.offset)*alpha;
      } else if (type==='bye') {
        if (this.host) {
          this.secret=null;
          this.lost();
          this.status='Player left · waiting';
        } else this.close('The host closed the room.');
      } else if (['pose','ready','lobby','state','impact'].includes(type)) this.onMessage(m);
    });
  }

  ping() {
    this.lastPing=this.sent=now();
    this.send(['ping',this.sent]);
  }

  send(packet) {
    const conn=this.link;
    if (!conn?.open) return;
    const queued=conn.dataChannel?.bufferedAmount || 0;
    if (queued>131072) return this.lost();
    if (packet[0]==='pose' && queued>8192) return;
    try {conn.send(JSON.stringify(packet));} catch {this.lost();}
  }

  lost() {
    if (!this.active) return;
    const connected=this.online;
    this.drop();
    if (connected) {
      this.seatUntil=now()+30000;
      this.onLink(false);
    }
    if (this.host) this.status=this.secret?'Waiting for rejoin':'Waiting for player';
    else if (++this.attempts>8) this.close('Connection lost. Join again with the room code.');
    else {
      this.status='Reconnecting…';
      this.nextDial=now()+Math.min(4500,750*this.attempts);
    }
  }

  check() {
    const t=now();
    if (this.link && t-this.lastRx>(this.online?7000:10000)) {
      if (this.firstDial && !this.host) return this.close('Connection timed out. Check the code or network.');
      this.lost();
      if (!this.active) return;
    }
    if (this.online && t-this.lastPing>950) this.ping();
    if (!this.online && this.host && this.secret && t>this.seatUntil) {
      this.secret=null;
      this.status='Waiting for player';
    }
    if (this.registration && t>this.registration && !this.online) return this.close(signalError);
    if (this.nextSignal && t>=this.nextSignal) {
      this.nextSignal=t+3500;
      if (!this.registration) this.registration=t+15000;
      if (this.peer.destroyed && !this.online) {
        if (this.firstDial) return this.close(signalError);
        this.register();
      } else if (this.peer.disconnected && !this.peer.destroyed) {
        try {this.peer.reconnect();} catch { /* retry until the deadline */ }
      }
    }
    if (this.nextDial && t>=this.nextDial) this.dial();
  }

  drop() {
    const conn=this.link;
    this.link=null;
    this.online=false;
    this.rtt=null;
    this.offset=0;
    conn?.close();
  }

  close(reason='Offline') {
    clearInterval(this.timer);
    this.active=false;
    this.generation++;
    if (this.online) this.send(['bye']);
    this.drop();
    const peer=this.peer;
    this.peer=null;
    peer?.destroy();
    this.status=reason;
    this.secret=this.code=null;
    this.onLink(false);
  }
}
