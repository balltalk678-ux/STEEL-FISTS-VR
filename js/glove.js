const T=AFRAME.THREE;
const start=new T.Vector3(), end=new T.Vector3(), delta=new T.Vector3();
const expanded=new T.Vector3(), closest=new T.Vector3();

// The input segment has already been transformed into the shape's axes.
function closestToOrigin(a,b) {
  delta.subVectors(b,a);
  const lengthSq=delta.lengthSq();
  const t=lengthSq ? T.MathUtils.clamp(-a.dot(delta)/lengthSq,0,1) : 0;
  return closest.copy(a).addScaledVector(delta,t);
}

export class GloveCollider {
  constructor(glove,knuckles,colour) {
    this.glove=glove;
    this.knuckles=knuckles;
    this.colour=colour;
    this.center=new T.Vector3();
    this.previous=new T.Vector3();
    this.inverseRotation=new T.Quaternion();
    this.previousInverse=new T.Quaternion();
    this.radii=new T.Vector3();
    this.padOffset=new T.Vector3();
    knuckles.geometry.computeBoundingBox();
    this.pad=knuckles.geometry.boundingBox;
    this.debug=null;
  }

  showDebug(enabled,scene) {
    if (enabled && !this.debug) {
      const material=new T.MeshBasicMaterial({
        color:this.colour, transparent:true, opacity:.48, depthWrite:false,
        depthTest:false, fog:false
      });
      // Render the measured collider independently of the visible glove.
      this.debug=new T.Group();
      const shell=new T.Mesh(new T.SphereGeometry(1,20,14),material);
      const pad=new T.Mesh(this.knuckles.geometry,material);
      shell.renderOrder=pad.renderOrder=3;
      this.debug.add(shell,pad);
      scene.add(this.debug);
    }
    if (this.debug) this.debug.visible=enabled && this.glove.parent.visible;
    this.debugEnabled=enabled;
  }

  samplePrevious() {
    // Read the previous grip *after* the rig has moved. This keeps both
    // ends of the sweep in the same frame, including during a snap turn.
    this.glove.updateWorldMatrix(true,false);
    this.glove.matrixWorld.decompose(this.previous,this.previousInverse,this.radii);
    this.previousInverse.invert();
  }

  update(wasActive) {
    if (this.debug) this.debug.visible=this.debugEnabled && this.glove.parent.visible;
    if (!this.glove.parent.visible) return;
    // Both striking surfaces share the grip's axes. Read the rendered
    // transforms after locomotion, including the glove's local offset.
    this.glove.updateWorldMatrix(true,false);
    this.glove.matrixWorld.decompose(this.center,this.inverseRotation,this.radii);
    this.inverseRotation.invert();
    this.knuckles.getWorldPosition(this.padOffset);
    this.padOffset.sub(this.center).applyQuaternion(this.inverseRotation);
    if (!wasActive) {
      this.previous.copy(this.center);
      this.previousInverse.copy(this.inverseRotation);
    }
    if (this.debug?.visible) {
      this.debug.position.copy(this.center);
      this.debug.quaternion.copy(this.inverseRotation).invert();
      this.debug.children[0].scale.copy(this.radii);
      this.debug.children[1].position.copy(this.padOffset);
    }
  }

  // Sweep a spherical target relative to the hand, or test a forearm
  // segment. The joint radius belongs to the opponent, in world metres.
  touches(a,b,radius,sweep=false) {
    if (sweep) start.subVectors(a,this.previous).applyQuaternion(this.previousInverse);
    else start.subVectors(a,this.center).applyQuaternion(this.inverseRotation);
    end.subVectors(b,this.center).applyQuaternion(this.inverseRotation);
    expanded.copy(this.radii).addScalar(radius);
    start.divide(expanded);
    end.divide(expanded);
    if (closestToOrigin(start,end).lengthSq()<=1) return true;

    start.multiply(expanded).sub(this.padOffset);
    end.multiply(expanded).sub(this.padOffset);
    return this.pad.distanceToPoint(closestToOrigin(start,end))<=radius;
  }
}
