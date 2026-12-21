const T = AFRAME.THREE;

export function buildArena(scene) {
  const arena = new T.Group();
  scene.add(arena);
  const material = (color, lit = true) => new (lit ? T.MeshStandardMaterial : T.MeshBasicMaterial)({color});
  const navy = material(0x162235), canvas = material(0x314964), dark = material(0x101726);
  const white = material(0xccdfed, false), cyan = material(0x37ebdf, false), red = material(0xff6344, false);
  const boxGeometry = new T.BoxGeometry(1, 1, 1);
  const boxBatches = new Map();
  function box(x,y,z,w,h,d,mat) {
    const item = new T.Object3D();
    item.position.set(x,y,z);
    item.scale.set(w,h,d);
    if (!boxBatches.has(mat)) boxBatches.set(mat,[]);
    boxBatches.get(mat).push(item);
    return item;
  }
  function band(radius, width, y, mat) {
    const mesh = new T.Mesh(new T.RingGeometry(radius-width, radius, 64), mat);
    mesh.rotation.x = -Math.PI/2;
    mesh.position.y = y;
    arena.add(mesh);
  }
  box(0,-.69,0,67,1,67,dark);
  box(0,-.19,-.94,6.45,.36,6.45,navy);
  box(0,-.032,-.94,6.2,.062,6.2,canvas);
  band(1.3,.026,.004,white);
  band(.81,.009,.004,cyan);
  const mark=document.createElement('canvas');
  mark.width=512;
  mark.height=256;
  const ink=mark.getContext('2d');
  ink.textAlign='center';
  ink.font='italic 900 86px sans-serif';
  ink.fillStyle='#afc8d9';
  ink.fillText('STEEL',256,108);
  ink.fillText('FISTS',256,190);
  ink.fillStyle='#62e7e0';
  ink.fillRect(119,214,274,5);
  const print=new T.CanvasTexture(mark);
  print.colorSpace=T.SRGBColorSpace;
  const logo=new T.Mesh(new T.PlaneGeometry(2.22,1.11),new T.MeshBasicMaterial({
    map:print,transparent:true,opacity:.58,depthWrite:false
  }));
  logo.rotation.x=-Math.PI/2;
  logo.position.y=.006;
  arena.add(logo);
  for (const x of [-1,1]) {
    box(x*2.86,.004,-.94,.018,.007,5.72,white);
    for (const z of [-1,1]) {
      const color = x === z ? cyan : red;
      box(x*3.05,.67,-.94+z*3.05,.15,1.34,.15,navy);
      box(x*3.05,1.38,-.94+z*3.05,.17,.09,.17,color);
    }
  }
  for (const z of [-1,1]) box(0,.004,-.94+2.86*z,5.72,.007,.018,white);
  for (const y of [.47,.77,1.07,1.35]) {
    const mat = y === .77 || y === 1.07 ? white : cyan;
    for (const side of [-1,1]) {
      box(0,y,-.94+side*3.05,6.1,.032,.032,mat);
      box(side*3.05,y,-.94,.032,.032,6.1,mat);
    }
  }

  // Instanced silhouettes and tier sections keep the arena cheap to render in stereo.
  const sectors = 36, rows = 8, fans = 6;
  const tiers = new T.InstancedMesh(boxGeometry, navy, sectors*rows);
  const torsos = new T.InstancedMesh(new T.CylinderGeometry(.16,.22,.38,5), white, sectors*rows*fans);
  const heads = new T.InstancedMesh(new T.IcosahedronGeometry(.126,0), white, sectors*rows*fans);
  const matrix = new T.Object3D();
  const tint = new T.Color();
  const colors = [0x344560,0x55667e,0x517888,0x9a5755,0x89aabd,0x353a55];
  let fan = 0, tier = 0;
  for (let row=0; row<rows; row++) {
    const radius = 7.4+row*.92, base = .06+row*.53;
    for (let sector=0; sector<sectors; sector++) {
      const angle = sector/sectors*Math.PI*2;
      matrix.position.set(Math.sin(angle)*radius,base-.18,Math.cos(angle)*radius-.94);
      matrix.rotation.y = angle;
      matrix.scale.set(radius*.173,.42,1.04);
      matrix.updateMatrix();
      tiers.setMatrixAt(tier++,matrix.matrix);
      for (let j=0; j<fans; j++) {
        const a = angle+(j-2.5)*.026, offset = Math.sin(fan*93.1)*.12;
        matrix.position.set(Math.sin(a)*radius,base+.21+offset,Math.cos(a)*radius-.94);
        matrix.scale.setScalar(.78+Math.sin(fan*7.21)*.16);
        matrix.updateMatrix();
        torsos.setMatrixAt(fan,matrix.matrix);
        torsos.setColorAt(fan,tint.setHex(colors[(fan+row)%colors.length]));
        matrix.position.y += .29*matrix.scale.y;
        matrix.updateMatrix();
        heads.setMatrixAt(fan,matrix.matrix);
        heads.setColorAt(fan++,tint.setHex(colors[(fan*5+row)%colors.length]));
      }
    }
  }
  arena.add(tiers,torsos,heads);
  for (const radius of [7,10.6,14.5]) {
    band(radius,.083, radius===7 ? .02 : (radius-7)*.57,cyan);
  }

  for (let i=0; i<12; i++) {
    const angle = i*Math.PI/6;
    const x = 13*Math.sin(angle), z = 13*Math.cos(angle)-.94;
    box(x,5,z,.28,10,.28,navy);
    box(x,8.5,z,.13,2.5,.13,i%3 ? cyan : red);
    const fixture = box(x*.49,7.3,(z+.94)*.49-.94,2.2,.22,.51,dark);
    fixture.rotation.y = angle;
    const lamp = box(fixture.position.x,7.17,fixture.position.z,1.92,.05,.41,i%3 ? white : cyan);
    lamp.rotation.y = angle;
  }
  band(7,.15,7.28,white);
  band(9,.12,9.05,cyan);
  for (const [mat, boxes] of boxBatches) {
    const batch = new T.InstancedMesh(boxGeometry,mat,boxes.length);
    for (const [index,item] of boxes.entries()) {
      item.updateMatrix();
      batch.setMatrixAt(index,item.matrix);
    }
    arena.add(batch);
  }
  scene.add(new T.HemisphereLight(0xc5e4ff,0x707084,2.05));
  const key = new T.DirectionalLight(0xffdbc8,2.55);
  key.position.set(-3,7,3);
  scene.add(key);
  const rim = new T.DirectionalLight(0x67afff,2);
  rim.position.set(4,4,-6);
  scene.add(rim);

  // Soft contact shadow with no real-time shadow pass.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 64;
  const ctx = shade.getContext('2d');
  const gradient = ctx.createRadialGradient(32,32,1,32,32,32);
  gradient.addColorStop(0,'#03060bab');
  gradient.addColorStop(1,'#03060b00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,64,64);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.3,1.03),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
  }));
  shadow.rotation.x = -Math.PI/2;
  shadow.position.y = .012;
  arena.add(shadow);
  return shadow;
}

