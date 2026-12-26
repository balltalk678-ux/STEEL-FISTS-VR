// Test fixture only. In each tab on the same localhost origin, run
// await import('./tools/test-signal.js') before creating a Peer with an ID.
// Reload the page to restore normal signaling. The game never imports this.
// WebRTC negotiation, ICE and the data channels are still browser-native.
if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
  throw new Error('Run the signaling fixture on localhost only.');
}

const bus='steel-fists:peerjs:test';
const address=id=>bus+':'+id;
const nativeSocket=window.WebSocket;

class LocalSignal {
  constructor(url) {
    this.id=url.searchParams.get('id');
    this.readyState=nativeSocket.CONNECTING;
    // A lock models exclusive ID registration and is released on tab exit.
    navigator.locks.request(address(this.id),{ifAvailable:true},lock=>{
      if (this.readyState===nativeSocket.CLOSED) return;
      const lifetime=new Promise(resolve=>{ this.release=resolve; });
      this.channel=new BroadcastChannel(bus);
      this.channel.onmessage=({data})=>{
        if (data.dst===this.id) this.deliver(data);
      };
      this.readyState=nativeSocket.OPEN;
      this.onopen?.(new Event('open'));
      this.deliver({type:lock?'OPEN':'ID-TAKEN'});
      if (!lock) this.close();
      return lifetime;
    });
  }

  deliver(message) {
    if (this.readyState!==nativeSocket.OPEN) return;
    this.onmessage?.(new MessageEvent('message',{data:JSON.stringify(message)}));
  }

  send(raw) {
    const {type,dst,payload}=JSON.parse(raw);
    if (!dst || type==='HEARTBEAT') return;
    this.channel.postMessage({type,dst,payload,src:this.id});
    if (type==='OFFER') {
      navigator.locks.query().then(({held})=>{
        if (!held.some(lock=>lock.name===address(dst))) this.deliver({type:'EXPIRE',src:dst});
      });
    }
  }

  close() {
    if (this.readyState===nativeSocket.CLOSED) return;
    this.readyState=nativeSocket.CLOSED;
    this.channel?.close();
    this.release?.();
    this.onclose?.(new CloseEvent('close',{code:1000,wasClean:true}));
  }
}

window.WebSocket=new Proxy(nativeSocket,{
  construct(target,args) {
    const url=new URL(args[0],location.href);
    if (url.pathname.endsWith('/peerjs') && url.searchParams.has('id')) {
      return new LocalSignal(url);
    }
    return Reflect.construct(target,args);
  }
});
