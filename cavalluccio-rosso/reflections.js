// A broad opening above the scene, with smaller, softer reflections on the opposite side.
// This light field belongs to the exhibit and therefore stays fixed as the camera moves.
import {DataTexture,DataUtils,EquirectangularReflectionMapping,HalfFloatType,
        LinearFilter,LinearSRGBColorSpace,RGBAFormat,Vector3} from './vendor/three.module.min.js';

function opening(direction,width,height,energy,softness) {
  const axis=new Vector3(...direction).normalize();
  const across=new Vector3().crossVectors(new Vector3(0,1,0),axis).normalize();
  const up=new Vector3().crossVectors(axis,across);
  return {axis,across,up,width,height,energy,softness};
}
const openings=[
  opening([-.62,.64,.58],.71,.23,5.6,.105),
  opening([.48,.81,-.34],.81,.32,3.8,.18),
  opening([.90,.19,.41],.17,.54,1.8,.12)
];
function smooth(q){q=Math.max(0,Math.min(1,q));return q*q*(3-2*q);}
function radiance(x,y,z,blur=0) {
  let value=.065+.40*smooth((y+.22)/1.16);
  for(const p of openings){
    const forward=x*p.axis.x+y*p.axis.y+z*p.axis.z;
    if(forward<.23)continue;
    const u=Math.abs((x*p.across.x+y*p.across.y+z*p.across.z)/forward);
    const v=Math.abs((x*p.up.x+y*p.up.y+z*p.up.z)/forward);
    const edge=p.softness+blur*.85;
    value+=p.energy*smooth((p.width+edge-u)/(2*edge))*smooth((p.height+edge-v)/(2*edge));
  }
  return value;
}

export function reflectionTexture(){
  const w=512,h=256,data=new Uint16Array(w*h*4);
  for(let j=0;j<h;j++){
    const latitude=((j+.5)/h-.5)*Math.PI;
    const y=Math.sin(latitude),horizontal=Math.cos(latitude);
    for(let i=0;i<w;i++){
      const longitude=((i+.5)/w-.5)*2*Math.PI;
      const energy=radiance(horizontal*Math.cos(longitude),y,horizontal*Math.sin(longitude));
      const k=(j*w+i)*4;
      data[k]=DataUtils.toHalfFloat(energy);
      data[k+1]=DataUtils.toHalfFloat(energy*.962);
      data[k+2]=DataUtils.toHalfFloat(energy*.912);
      data[k+3]=0x3c00;
    }
  }
  const t=new DataTexture(data,w,h,RGBAFormat,HalfFloatType);
  t.mapping=EquirectangularReflectionMapping;t.colorSpace=LinearSRGBColorSpace;
  t.magFilter=t.minFilter=LinearFilter;t.needsUpdate=true;
  return t;
}

// Fast lookup of the same lighting for the canvas renderer. Approximate roughness
// by widening the transition at each opening before building each cube map.
const size=48,maps=new Map();
export function reflectionSampler(roughness){
  const key=Math.round(roughness*10);
  if(!maps.has(key)){
    const map=new Float32Array(6*size*size);
    for(let face=0;face<6;face++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const u=2*(i+.5)/size-1,v=2*(j+.5)/size-1;
      const axis=face>>1,sign=(face&1)?-1:1;
      const x=axis===0?sign:u,y=axis===1?sign:axis===0?u:v,z=axis===2?sign:v;
      const inv=1/Math.hypot(x,y,z);
      map[(face*size+j)*size+i]=radiance(x*inv,y*inv,z*inv,key/10);
    }
    maps.set(key,map);
  }
  const map=maps.get(key);
  return (x,y,z)=>{
    const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);
    let face,scale,u,v;
    if(ax>=ay&&ax>=az){face=x<0?1:0;scale=ax;u=y;v=z;}
    else if(ay>=az){face=y<0?3:2;scale=ay;u=x;v=z;}
    else{face=z<0?5:4;scale=az;u=x;v=y;}
    const xx=Math.max(0,Math.min(size-1,(u/scale+1)*size*.5-.5));
    const yy=Math.max(0,Math.min(size-1,(v/scale+1)*size*.5-.5));
    const i=xx|0,j=yy|0,du=xx-i,dv=yy-j,index=(face*size+j)*size+i;
    const right=i+1<size?1:0,below=j+1<size?size:0;
    return (map[index]*(1-du)+map[index+right]*du)*(1-dv)
      +(map[index+below]*(1-du)+map[index+below+right]*du)*dv;
  };
}
