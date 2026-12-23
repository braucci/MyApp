const $=s=>document.querySelector(s);
const sound=$('#sound'),play=$('#play-audio'),mute=$('#mute-audio'),seek=$('#seek'),wave=$('#wave');
let firstInteraction=true,waveform=[],duration=451.535;
const format=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function icon(btn,id){btn.querySelector('use').setAttribute('href','#'+id);}
function drawWave(){
  if(!waveform.length)return;
  const width=wave.clientWidth,height=wave.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(!width||!height)return;
  if(wave.width!==Math.round(width*dpr)||wave.height!==Math.round(height*dpr)){wave.width=Math.round(width*dpr);wave.height=Math.round(height*dpr);}
  const ctx=wave.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const palette=getComputedStyle(document.documentElement);
  const played=palette.getPropertyValue('--wave-played').trim()||'#e4ab87';
  const remaining=palette.getPropertyValue('--wave-rest').trim()||'#abae97';
  const n=Math.max(12,Math.floor(width/3.5)),gap=width/n,progress=Number(seek.value)/duration;
  for(let i=0;i<n;i++){
    const amp=waveform[Math.min(waveform.length-1,Math.floor((i+.5)/n*waveform.length))];
    const h=Math.max(2,amp/100*(height-3));
    ctx.fillStyle=i/n<=progress?played:remaining;ctx.fillRect(i*gap,(height-h)/2,Math.max(1.4,gap*.51),h);
  }
}
function clock(){
  const time=sound.currentTime||0;
  seek.value=time;seek.setAttribute('aria-valuetext',format(time)+' di '+format(Math.round(duration)));
  $('#elapsed').textContent=format(time);drawWave();
}
function metadata(){if(Number.isFinite(sound.duration)){duration=sound.duration;seek.max=duration;$('#duration').textContent=format(Math.round(duration));}clock();}
function playState(){
  const paused=sound.paused;icon(play,paused?'play':'pause');
  play.setAttribute('aria-label',paused?'Riproduci l’audio della scena':'Metti in pausa la scena');play.title=paused?'Riproduci':'Pausa';
}
async function start(){
  $('#audio-error').hidden=true;
  try {await sound.play();}catch(e){if(e.name!=='AbortError'){$('#audio-error').textContent='Tocca Riproduci per avviare l’audio della scena.';$('#audio-error').hidden=false;}}
}
play.onclick=()=>{firstInteraction=false;if(sound.paused)start();else sound.pause();};
$('#scene').addEventListener('pointerdown',()=>{if(firstInteraction){firstInteraction=false;start();}},{once:true});
mute.onclick=()=>{sound.muted=!sound.muted;};
sound.addEventListener('volumechange',()=>{icon(mute,sound.muted?'mute':'volume');mute.setAttribute('aria-pressed',String(sound.muted));mute.setAttribute('aria-label',sound.muted?'Riattiva il suono':'Disattiva il suono');mute.title=mute.getAttribute('aria-label');});
sound.addEventListener('play',playState);sound.addEventListener('pause',playState);
sound.addEventListener('loadedmetadata',metadata);sound.addEventListener('durationchange',metadata);sound.addEventListener('timeupdate',clock);
sound.addEventListener('error',()=>{$('#audio-error').textContent='Impossibile caricare l’audio. Ricarica la pagina per riprovare.';$('#audio-error').hidden=false;});
seek.addEventListener('input',()=>{if(sound.readyState>=1)sound.currentTime=Number(seek.value);clock();});
window.addEventListener('palettechange',drawWave);
new ResizeObserver(drawWave).observe(wave);
fetch('assets/onda.json').then(r=>r.json()).then(data=>{waveform=data;drawWave();});
metadata();
import('./viewer.js').then(m=>m.openViewer()).catch(()=>{
  $('#gesture').textContent='Modello non disponibile. Ricarica per riprovare.';
  $('#model-panel .tool-group').hidden=true;
});
