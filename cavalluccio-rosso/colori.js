(() => {
  const root=document.documentElement;
  const panel=document.querySelector('.appearance');
  const paper=document.querySelector('#paper-color');
  const accent=document.querySelector('#accent-color');
  const buttons=[...panel.querySelectorAll('[data-preset]')];
  const presets={
    avorio:['#f7f5ee','#a5382c'],
    golfo:['#eef4f1','#22696a'],
    notturno:['#202631','#e2a983']
  };
  const key='bellavista.palette.v1';
  const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const mix=(a,b,t)=>'#'+channels(a).map((v,i)=>Math.round(v+(channels(b)[i]-v)*t).toString(16).padStart(2,'0')).join('');
  function luminance(color){
    const c=channels(color).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    return .2126*c[0]+.7152*c[1]+.0722*c[2];
  }
  function contrast(a,b){
    const x=luminance(a)+.05,y=luminance(b)+.05;
    return Math.max(x,y)/Math.min(x,y);
  }
  function inkOn(bg){return contrast(bg,'#161c20')>contrast(bg,'#fffdfa')?'#161c20':'#fffdfa';}
  function readable(color,bg,ratio=4.5){
    const ink=inkOn(bg);
    for(let i=0;i<=20;i++){
      const candidate=mix(color,ink,i/20);
      if(contrast(candidate,bg)>=ratio)return candidate;
    }
    return ink;
  }
  function apply(bg,hue,save){
    const ink=inkOn(bg),dark=ink==='#fffdfa',tint=mix(hue,ink,.45);
    const stageA=dark?mix(bg,'#dcd5c9',.22):mix(bg,'#ffffff',.47);
    const stageB=dark?mix(bg,'#dcd5c9',.12):mix(bg,tint,.085);
    const stageC=dark?mix(bg,'#dcd5c9',.07):mix(bg,tint,.15);
    const surface=mix(bg,ink,dark?.09:.055);
    const player=mix('#232a2c',hue,.16);
    const values={
      paper:bg,ink,red:readable(hue,bg),fine:mix(bg,ink,.21),dim:readable(mix(bg,ink,.67),bg),
      accent:hue,'stage-a':stageA,'stage-b':stageB,'stage-c':stageC,
      'stage-ink':readable(inkOn(stageB),stageB),'control-bg':mix(bg,stageA,.35),
      surface,'surface-hover':mix(surface,ink,.12),'sound-bg':player,
      'play-ink':inkOn(hue),'wave-played':readable(mix(hue,'#fff2dd',.55),player),
      'wave-rest':readable(mix(player,'#e1e2d5',.64),player)
    };
    for(const [name,value] of Object.entries(values))root.style.setProperty('--'+name,value);
    root.style.colorScheme=dark?'dark':'light';
    document.querySelector('meta[name=theme-color]').content=bg;
    paper.value=bg;accent.value=hue;
    for(const button of buttons){
      const [b,h]=presets[button.dataset.preset];
      button.setAttribute('aria-pressed',String(bg===b&&hue===h));
    }
    if(save)try{localStorage.setItem(key,JSON.stringify([bg,hue]));}catch{}
    window.dispatchEvent(new Event('palettechange'));
  }
  let selection=presets.golfo;
  try{
    const stored=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(stored)&&stored.length===2&&stored.every(c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)))selection=stored;
  }catch{}
  apply(...selection,false);
  for(const button of buttons)button.onclick=()=>apply(...presets[button.dataset.preset],true);
  for(const input of [paper,accent])input.addEventListener('input',()=>apply(paper.value,accent.value,true));
  document.addEventListener('pointerdown',e=>{if(panel.open&&!panel.contains(e.target))panel.open=false;});
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.open=false;panel.querySelector('summary').focus();}});
})();
