const T=AFRAME.THREE;
const start=new T.Vector3(), end=new T.Vector3(), delta=new T.Vector3();

export class GloveCollider {
  constructor(glove,radius,colour) {
    this.glove=glove;
    this.radius=radius;
    this.colour=colour;
    this.center=new T.Vector3();
    this.previous=new T.Vector3();
    this.debug=null;
  }

  showDebug(enabled,scene) {
    if (enabled && !this.debug) {
      const material=new T.MeshBasicMaterial({
        color:this.colour, transparent:true, opacity:.48, depthWrite:false,
        depthTest:false, fog:false
      });
      // Render the measured collider independently of the visible glove.
      this.debug=new T.Mesh(new T.SphereGeometry(this.radius,20,14),material);
      this.debug.renderOrder=3;
      scene.add(this.debug);
    }
    if (this.debug) this.debug.visible=enabled && this.glove.parent.visible;
    this.debugEnabled=enabled;
  }

  samplePrevious() {
    // Read the previous grip *after* the rig has moved. This keeps both
    // ends of the sweep in the same frame, including during a snap turn.
    this.glove.getWorldPosition(this.previous);
  }

  update(wasActive) {
    if (this.debug) this.debug.visible=this.debugEnabled && this.glove.parent.visible;
    if (!this.glove.parent.visible) return;
    this.glove.getWorldPosition(this.center);
    if (!wasActive) this.previous.copy(this.center);
    if (this.debug?.visible) this.debug.position.copy(this.center);
  }

  // Closest point of the relative sweep (or forearm segment) in world space.
  touches(a,b,radius,sweep=false) {
    start.subVectors(a,sweep ? this.previous : this.center);
    end.subVectors(b,this.center);
    delta.subVectors(end,start);
    const lengthSq=delta.lengthSq();
    const t=lengthSq ? T.MathUtils.clamp(-start.dot(delta)/lengthSq,0,1) : 0;
    return start.addScaledVector(delta,t).lengthSq()<=(this.radius+radius)**2;
  }
}
