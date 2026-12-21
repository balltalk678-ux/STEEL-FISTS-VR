// The Blender models share the existing hand pivots. The original meshes
// remain available for pose sampling and as a fallback during loading.
export function installGloveArt(hands, model) {
  const pair = hands.map(hand => {
    const side = hand.side < 0 ? 'L' : 'R';
    const art = model.getObjectByName('Glove' + side);
    const shell = art?.getObjectByName('ImpactShell' + side);
    if (!shell?.geometry.index) throw new Error('Missing glove shell ' + side);
    return {hand, art, shell};
  });

  for (const {hand, art, shell} of pair) {
    for (const item of hand.root.children) item.visible = false;
    art.position.set(0, 0, 0);
    hand.root.add(art);
    hand.art = art;
    hand.impactShell = shell;
  }
}
