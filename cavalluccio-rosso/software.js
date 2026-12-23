// A small orthographic rasterizer for devices where the browser has disabled WebGL.
// The geometry, camera and photographic textures are the same as in the WebGL view.
import {Matrix4,Vector3} from './vendor/three.module.min.js';
import {reflectionSampler} from './reflections.js';

const linear=new Float32Array(256),display=new Uint8ClampedArray(4097);
for(let i=0;i<linear.length;i++){
  const c=i/255;linear[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
}
for(let i=0;i<display.length;i++){
  const c=i/4096;display[i]=255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055);
}
function displayChannel(diffuse,reflection){
  const base=linear[Math.min(255,Math.max(0,Math.round(diffuse)))];
  return display[Math.min(4096,Math.round((base+reflection)*4096))];
}

export function softwareRenderer(host,model,camera) {
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  host.append(canvas);
  const parts=[], light=new Vector3(-.6,.88,.72).normalize(), matrix=new Matrix4();
  model.updateMatrixWorld(true);
  model.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const g=mesh.geometry, pos=g.attributes.position, norm=g.attributes.normal, uv=g.attributes.uv;
    const source=mesh.material.map.image;
    const tc=document.createElement('canvas'); tc.width=source.width;tc.height=source.height;
    const tx=tc.getContext('2d',{willReadFrequently:true});tx.drawImage(source,0,0);
    const varnish=mesh.material.clearcoat||0;
    const glossy=varnish>0||mesh.material.roughness<=.55;
    const normals=glossy?new Float32Array(pos.count*3):null;
    const tint=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const n=new Vector3().fromBufferAttribute(norm,i).transformDirection(mesh.matrixWorld);
      tint[i]=.69+.33*Math.max(0,n.dot(light))+.07*n.y;
      if(normals)n.toArray(normals,3*i);
    }
    const attr=g.attributes.color;
    let painted=null;
    if(attr){
      const convert=c=>255*(c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055);
      painted=new Float32Array(pos.count*3);
      for(let i=0;i<pos.count;i++){
        painted[i*3]=convert(attr.getX(i))*tint[i];
        painted[i*3+1]=convert(attr.getY(i))*tint[i];
        painted[i*3+2]=convert(attr.getZ(i))*tint[i];
      }
    }
    const sample=glossy?reflectionSampler(varnish?mesh.material.clearcoatRoughness:mesh.material.roughness):null;
    const reflectance=.012+.029*varnish+.045*mesh.material.metalness;
    parts.push({pos,uv,painted,mesh,normals,sample,reflectance,spec:new Float32Array(pos.count),idx:g.index.array,xy:new Float32Array(pos.count*3),tint,
      tw:tc.width,th:tc.height,pixels:tx.getImageData(0,0,tc.width,tc.height).data});
  });
  let img,depth,w=0,h=0;
  function render(){
    const cw=host.clientWidth,ch=host.clientHeight;
    if(!cw||!ch)return;
    const ratio=Math.min(window.devicePixelRatio||1,850/cw,650/ch);
    const W=Math.round(cw*ratio),H=Math.round(ch*ratio);
    if(w!==W||h!==H){w=canvas.width=W;h=canvas.height=H;img=ctx.createImageData(w,h);depth=new Float32Array(w*h)}
    img.data.fill(0);depth.fill(Infinity);
    // With an orthographic camera all vertices share the same outward view direction.
    const e=camera.matrixWorld.elements,vx=e[8],vy=e[9],vz=e[10];
    for(const p of parts){
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(p.mesh.matrixWorld);
      const m=matrix.elements,v=p.pos.array,t=p.uv.array,xy=p.xy,ind=p.idx,b=img.data;
      for(let i=0;i<v.length;i+=3){
        const x=v[i],y=v[i+1],z=v[i+2];
        xy[i]=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*w*.5;
        xy[i+1]=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*h*.5;
        xy[i+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
        if(p.sample){
          const nx=p.normals[i],ny=p.normals[i+1],nz=p.normals[i+2];
          const nv=Math.max(0,nx*vx+ny*vy+nz*vz);
          if(nv>0){
            const r=2*nv,edge=1-nv;
            p.spec[i/3]=p.sample(r*nx-vx,r*ny-vy,r*nz-vz)*(p.reflectance+.066*edge**5);
          }else p.spec[i/3]=0;
        }
      }
      for(let f=0;f<ind.length;f+=3){
        const a=ind[f],d=ind[f+1],c=ind[f+2],aa=a*3,dd=d*3,cc=c*3;
        const x=xy[aa],y=xy[aa+1],dx=xy[dd]-x,dy=xy[dd+1]-y,ex=xy[cc]-x,ey=xy[cc+1]-y;
        const det=dx*ey-dy*ex;
        if(det>=-.00001)continue;
        const l=Math.max(0,Math.ceil(Math.min(x,x+dx,x+ex)-.5)),r=Math.min(w-1,Math.floor(Math.max(x,x+dx,x+ex)-.5));
        const top=Math.max(0,Math.ceil(Math.min(y,y+dy,y+ey)-.5)),bottom=Math.min(h-1,Math.floor(Math.max(y,y+dy,y+ey)-.5));
        const z=xy[aa+2],dz=xy[dd+2]-z,ez=xy[cc+2]-z;
        const ua=t[2*a],va=t[2*a+1],du=t[2*d]-ua,eu=t[2*c]-ua,dv=t[2*d+1]-va,ev=t[2*c+1]-va;
        const lighting=p.tint[a],dl=p.tint[d]-lighting,el=p.tint[c]-lighting;
        const refl=p.spec[a],ds=p.spec[d]-refl,es=p.spec[c]-refl;
        const ink=p.painted;
        const rr=ink?ink[aa]:0, gg=ink?ink[aa+1]:0, bb=ink?ink[aa+2]:0;
        const dr=ink?ink[dd]-rr:0,dg=ink?ink[dd+1]-gg:0,db=ink?ink[dd+2]-bb:0;
        const er=ink?ink[cc]-rr:0,eg=ink?ink[cc+1]-gg:0,eb=ink?ink[cc+2]-bb:0;
        for(let j=top;j<=bottom;j++){
          let s=((l+.5-x)*ey-(j+.5-y)*ex)/det, q=((j+.5-y)*dx-(l+.5-x)*dy)/det;
          for(let i=l;i<=r;i++,s+=ey/det,q-=dy/det){
            if(s<0||q<0||s+q>1)continue;
            const zi=z+s*dz+q*ez, off=j*w+i;
            if(zi>=depth[off])continue;
            depth[off]=zi;
            const reflect=Math.max(0,refl+s*ds+q*es),k=off*4;
            let colR,colG,colB;
            if(ink){
              colR=rr+s*dr+q*er;colG=gg+s*dg+q*eg;colB=bb+s*db+q*eb;
            }else{
              const u=Math.max(0,Math.min(p.tw-1,((ua+du*s+eu*q)*p.tw)|0)),v=Math.max(0,Math.min(p.th-1,((va+dv*s+ev*q)*p.th)|0));
              const tex=(v*p.tw+u)*4,shade=lighting+dl*s+el*q;
              colR=p.pixels[tex]*shade;colG=p.pixels[tex+1]*shade;colB=p.pixels[tex+2]*shade;
            }
            b[k]=displayChannel(colR,reflect);
            b[k+1]=displayChannel(colG,reflect*.962);
            b[k+2]=displayChannel(colB,reflect*.912);b[k+3]=255;
          }
        }
      }
    }
    ctx.putImageData(img,0,0);
    // Project the shadow onto the floor beneath the plinth using the current camera.
    if(camera.position.y>0){
      const onFloor=(x,z)=>{
        const v=new Vector3(x,-.025,z).project(camera);
        return [(v.x+1)*w/2,(1-v.y)*h/2];
      };
      const o=onFloor(.07,-.04),a=onFloor(3.2,-.04),c=onFloor(.07,1.52);
      ctx.save();ctx.globalCompositeOperation='destination-over';
      ctx.setTransform(a[0]-o[0],a[1]-o[1],c[0]-o[0],c[1]-o[1],o[0],o[1]);
      const shade=ctx.createRadialGradient(0,0,.2,0,0,1.22);
      shade.addColorStop(0,'rgba(63,47,30,.32)');shade.addColorStop(.64,'rgba(63,47,30,.18)');shade.addColorStop(1,'rgba(63,47,30,0)');
      ctx.fillStyle=shade;ctx.fillRect(-1.25,-1.25,2.5,2.5);ctx.restore();
    }
  }
  return render;
}
