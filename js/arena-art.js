const T=AFRAME.THREE;

// Paint the arena's static surfaces once. Shared UVs let a single texture
// cover the circumference of a whole tier.
export function paint(width,height,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=2;
  return texture;
}

function randomSource(seed) {
  return ()=>{
    seed=(1664525*seed+1013904223)>>>0;
    return seed/4294967296;
  };
}

export function emblem(c,x,y,size,color) {
  c.save();
  c.translate(x-size*.4,y-size*.36);
  c.transform(size/100,0,-size/370,size/100,0,0);
  c.fillStyle=color;
  c.fill(new Path2D('M0 0H100V15H16V28H46V72H0V56H30V43H0ZM54 28H100V43H70V51H92V64H70V72H54Z'));
  c.restore();
}

export function text(c,label,x,y,size,color,limit) {
  c.save();
  c.translate(x,y);
  c.transform(1,0,-.16,1,0,0);
  c.textAlign='center';
  c.textBaseline='middle';
  c.fillStyle=color;
  c.font=size+'px Anton, Impact, sans-serif';
  c.fillText(label,0,0,limit);
  c.restore();
}

export function matArt() {
  return paint(1024,1024,(c,w,h)=>{
    const radial=c.createRadialGradient(512,465,45,512,490,640);
    radial.addColorStop(0,'#4b678e');
    radial.addColorStop(.68,'#263e65');
    radial.addColorStop(1,'#0e1831');
    c.fillStyle=radial;
    c.fillRect(0,0,w,h);
    c.strokeStyle='#becfec99';
    c.lineWidth=3;
    c.strokeRect(52,52,920,920);
    c.lineWidth=1;
    c.strokeRect(64,64,896,896);
    c.translate(512,512);
    for(let i=0;i<4;i++) {
      const tint=i%2 ? '#36c8ec' : '#fb572f';
      c.fillStyle=tint;
      c.fill(new Path2D('M-510 -510 H-314 L-510 -314Z'));
      c.strokeStyle=tint;
      c.lineWidth=6;
      c.stroke(new Path2D('M-499 -295L-295 -499'));
      c.fillStyle='#a2c7df';
      for(let j=0;j<27;j++) c.fillRect(-260+j*20,-483,2,j%5===0?15:6);
      text(c,'STEEL FISTS',0,-415,34,'#c0d9e8',235);
      c.rotate(Math.PI*.5);
    }
    c.lineWidth=3;
    c.strokeStyle='#a8c1de8f';
    c.beginPath();
    c.arc(0,0,264,0,Math.PI*2);
    c.stroke();
    c.lineWidth=10;
    c.setLineDash([1.5,10.5]);
    c.beginPath();
    c.arc(0,0,249,0,Math.PI*2);
    c.stroke();
    c.setLineDash([]);
    emblem(c,3,-19,276,'#bfdef2');
    text(c,'THE STEEL DOME',0,123,34,'#bfdef2',320);
    // Subtle cloth grain baked into the albedo.
    const image=c.getImageData(0,0,w,h);
    const noise=randomSource(371);
    for(let i=0;i<image.data.length;i+=4) {
      const n=(noise()-.5)*11;
      image.data[i]+=n;
      image.data[i+1]+=n;
      image.data[i+2]+=n;
    }
    c.putImageData(image,0,0);
  });
}

export function crowdArt() {
  return paint(2048,512,(c,w,h)=>{
    const rand=randomSource(8453);
    const back=c.createLinearGradient(0,0,0,h);
    back.addColorStop(0,'#273363');
    back.addColorStop(.55,'#293d74');
    back.addColorStop(1,'#0d1e43');
    c.fillStyle=back;
    c.fillRect(0,0,w,h);
    const palette=['#0c1632','#132552','#0e2344','#0d1a36','#14244c','#14284e','#23203c'];
    for(let row=0;row<10;row++) {
      const y=row*51+27;
      c.fillStyle='#080f2380';
      c.fillRect(0,y+11,w,28);
      for(let col=0;col<64;col++) {
        const x=col*32;
        if (col%16===0 || col%16===1) {
          c.fillStyle='#639cd7';
          c.fillRect(x,y+8,28,2);
          c.fillRect(x,y+33,28,2);
          continue;
        }
        c.save();
        c.translate(x+16+rand()*12-6,y+rand()*20);
        c.rotate((rand()-.5)*.23);
        const shirt=palette[Math.floor(rand()*palette.length)];
        const rim=rand()>.76 ? '#744159' : rand()>.64?'#4376be':'#203e75';
        const cheer=rand();
        c.lineCap='round';
        for(const side of [-1,1]) {
          if(cheer+rand()*.36<.68) continue;
          const armX=side*(8+rand()*23),armY=-22-rand()*24;
          c.lineWidth=7;
          c.strokeStyle=rand()>.25?'#070f26':'#4c639d';
          c.beginPath();
          c.moveTo(side*12,3);
          c.lineTo(side*22,-14);
          c.lineTo(armX,armY);
          c.stroke();
          c.fillStyle='#172747';
          c.fillRect(armX-4,armY-5,8,8);
          c.fillStyle=rim;
          c.fillRect(armX-4,armY-6,8,2);
          if(rand()<.24) {
            c.fillStyle=rand()>.35?'#77e6ff':'#ffc19b';
            c.fillRect(armX-2,armY-22,4,18);
          }
        }
        c.fillStyle=shirt;
        c.strokeStyle=rim;
        c.lineWidth=1.5;
        c.beginPath();
        c.moveTo(-18,33); c.lineTo(-15,4);
        c.quadraticCurveTo(-11,-7,0,-6);
        c.quadraticCurveTo(13,-5,16,4);
        c.lineTo(18,33);
        c.stroke();c.fill();
        c.fillStyle='#08132c';
        c.beginPath();
        c.ellipse(0,-14,7+rand(),12+rand()*3,0,0,2*Math.PI);
        c.stroke();c.fill();
        c.fillStyle=rim;
        c.globalAlpha=.5;
        c.fillRect(-6,-15,3,8);
        if(rand()<.3) c.fillRect(-9,6,16,3);
        c.restore();
      }
    }
    for(let i=0;i<420;i++) {
      const x=rand()*w,y=rand()*h;
      c.fillStyle=rand()>.3?'#a8d6ff':'#ffc5ae';
      c.fillRect(x,y,1+rand()*3,2);
    }
    const wash=c.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,'#729bff27');
    wash.addColorStop(.34,'#2434640a');
    wash.addColorStop(1,'#040a2080');
    c.fillStyle=wash;
    c.fillRect(0,0,w,h);
  });
}

// Repeat the event graphics as LED ribbons and large video boards.
export function eventArt(board=false) {
  const texture=paint(1024,board?384:96,(c,w,h)=>{
    c.fillStyle='#080d24';
    c.fillRect(0,0,w,h);
    for(const side of [-1,1]) {
      c.save();
      c.translate(side===1 ? 0 : w,0);
      c.scale(side,1);
      const color=side===1?'#18aeff':'#ff4e22';
      c.fillStyle=color;
      c.fillRect(0,0,512,4);
      c.fillRect(0,h-4,512,4);
      c.transform(1,0,-.32,1,0,0);
      for(let j=0;j<10;j++) {
        c.globalAlpha=1-j*.1;
        c.fillRect(j*26,7,17,h-14);
      }
      c.restore();
    }
    if(board) {
      emblem(c,512,157,285,'#ebfaff');
      text(c,'STEEL FISTS',512,310,67,'#ff6228',392);
    } else {
      text(c,'THE STEEL DOME',512,50,62,'#abdbff',492);
    }
    c.fillStyle='#03061b66';
    for(let y=0;y<h;y+=4) c.fillRect(0,y,w,1);
  });
  return texture;
}

export function haloArt() {
  return paint(128,128,c=>{
    const glow=c.createRadialGradient(64,64,1,64,64,64);
    glow.addColorStop(0,'#ffffff');
    glow.addColorStop(.09,'#ffffffb0');
    glow.addColorStop(.21,'#ffffff54');
    glow.addColorStop(.52,'#ffffff14');
    glow.addColorStop(1,'#ffffff00');
    c.fillStyle=glow;
    c.fillRect(0,0,128,128);
  });
}

export function reflectionArt() {
  const map=paint(256,128,(c,w,h)=>{
    const ramp=c.createLinearGradient(0,0,0,h);
    ramp.addColorStop(0,'#415b9b');
    ramp.addColorStop(.4,'#15285e');
    ramp.addColorStop(.62,'#131e3c');
    ramp.addColorStop(1,'#253048');
    c.fillStyle=ramp;
    c.fillRect(0,0,w,h);
    for(let k=0;k<8;k++) {
      c.fillStyle=k%2?'#e5fcff':'#79bbff';
      c.fillRect(32*k+3,24,25,13);
      c.fillStyle='#4dbfff';
      c.fillRect(32*k+6,49,5,15);
    }
    c.fillStyle='#a4d4ff';
    c.fillRect(0,74,w,4);
  });
  map.mapping=T.EquirectangularReflectionMapping;
  return map;
}
