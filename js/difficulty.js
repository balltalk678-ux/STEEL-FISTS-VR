// Scale opponent decisions and damage only. Hand motion, strike timing,
// collision tests, player punches and the clock are shared across levels.
// Guard and commit are fractions of the windup. A null commit means
// any hit can interrupt a punch, as in the original fight.
export const difficulties=[
  {
    name:'Easy', color:'#36e3ff', hint:'Original balance',
    damage:1, rest:1, combo:.34, maxCombo:2, cover:0, guard:0, commit:null, stagger:3
  },
  {
    name:'Medium', color:'#ffd05b', hint:'Longer combos',
    damage:1.4, rest:.81, combo:.49, maxCombo:3, cover:.32, guard:0, commit:.55, stagger:3
  },
  {
    name:'Hard', color:'#ff793e', hint:'Guarded counters',
    damage:2.15, rest:.6, combo:.65, maxCombo:4, cover:.68, guard:.48, commit:0, stagger:4
  },
  {
    name:'Impossible', color:'#ff324b', hint:'Relentless counters',
    damage:3.9, rest:.38, combo:.83, maxCombo:5, cover:1, guard:1, commit:0, stagger:6
  }
];

export class DifficultyMenu {
  constructor(container) {
    this.index=0;
    this.stickReady=true;
    this.buttons=difficulties.map((level,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=level.name;
      button.style.setProperty('--neon',level.color);
      button.className='level';
      button.addEventListener('click',()=>this.select(index));
      container.append(button);
      return button;
    });
    this.select(0);
  }

  get selected() {
    return difficulties[this.index];
  }

  select(index) {
    this.index=index;
    this.buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    document.getElementById('level-hint').textContent=this.selected.hint;
    document.getElementById('hud').dataset.level=this.selected.name;
  }

  // Only the vertical axis of the right stick, only on the start/rematch screen.
  updateStick(source) {
    const axes=source?.gamepad?.axes;
    const y=axes?.[axes.length>=4 ? 3 : 1] ?? 0;
    if (Math.abs(y)<.3) this.stickReady=true;
    if (!this.stickReady || Math.abs(y)<.72) return;
    this.stickReady=false;
    this.select((this.index-Math.sign(y)+difficulties.length)%difficulties.length);
  }
}
