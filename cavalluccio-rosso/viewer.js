import * as THREE from './vendor/three.module.min.js';
import {OrbitControls} from './vendor/OrbitControls.js';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {softwareRenderer} from './software.js';
import {reflectionTexture} from './reflections.js';

export async function openViewer() {
  const host=document.querySelector('#scene'),poster=document.querySelector('#poster');
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-4,4,4,-4,.1,65);
  const controls=new OrbitControls(camera,host);
  controls.enablePan=false;controls.enableDamping=false;controls.minZoom=.65;controls.maxZoom=3.1;
  controls.minPolarAngle=.12;controls.maxPolarAngle=Math.PI*.85;controls.rotateSpeed=.75;
  controls.touches.TWO=THREE.TOUCH.DOLLY_PAN;
  const target=new THREE.Vector3(-.06,2.50,0);
  const initialOffset=new THREE.Vector3(-1.75,2.32,12.4);
  function reset(){
    controls.target.copy(target);
    camera.position.copy(target).add(initialOffset);
    camera.zoom=1;camera.updateProjectionMatrix();controls.update();queue();
  }
  let renderer,draw,frame=0;
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!host.clientWidth||!draw)return;camera.updateMatrixWorld();draw();});}
  reset();
  const gltf=await new GLTFLoader().loadAsync('assets/cavalluccio.gltf');
  scene.add(gltf.scene);
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.setClearColor(0,0);
    const sky=reflectionTexture(),filter=new THREE.PMREMGenerator(renderer);
    const studio=filter.fromEquirectangular(sky);
    sky.dispose();filter.dispose();
    scene.environment=studio.texture;scene.environmentIntensity=.83;
    scene.add(new THREE.HemisphereLight(0xfffaf2,0xbcafa2,1.15));
    const key=new THREE.DirectionalLight(0xfff6e8,1.16);key.position.set(-4,7,5);scene.add(key);
    const rim=new THREE.DirectionalLight(0xfff1de,.64);rim.position.set(3,5,-4);scene.add(rim);
    // Graduated contact shadow on a transparent ground plane.
    const sc=document.createElement('canvas');sc.width=sc.height=128;
    const sx=sc.getContext('2d'),g=sx.createRadialGradient(64,64,5,64,64,64);
    g.addColorStop(0,'rgba(49,39,26,.38)');g.addColorStop(.58,'rgba(56,44,32,.20)');g.addColorStop(1,'rgba(50,40,30,0)');
    sx.fillStyle=g;sx.fillRect(0,0,128,128);
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(7.7,3.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sc),transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=-.018;scene.add(shadow);
    host.append(renderer.domElement);
    draw=()=>renderer.render(scene,camera);
    renderer.domElement.addEventListener('webglcontextlost',e=>{
      e.preventDefault();renderer.domElement.remove();renderer.dispose();renderer=null;studio.dispose();
      draw=softwareRenderer(host,gltf.scene,camera);resize();
    },{once:true});
  }catch{
    renderer=null;draw=softwareRenderer(host,gltf.scene,camera);
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const aspect=w/h,frustum=Math.max(6.75,6.45/aspect);
    camera.top=frustum/2;camera.bottom=-camera.top;camera.left=-frustum*aspect/2;camera.right=-camera.left;
    camera.updateProjectionMatrix();renderer?.setSize(w,h,false);queue();
  }
  function zoom(factor){camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);camera.updateProjectionMatrix();controls.update();queue();}
  controls.addEventListener('change',queue);
  document.querySelector('#zoom-out').onclick=()=>zoom(1/1.2);
  document.querySelector('#zoom-in').onclick=()=>zoom(1.2);
  document.querySelector('#reset-view').onclick=reset;
  host.addEventListener('keydown',e=>{
    if(e.key==='Home')reset();
    else if(['+','=','-','_'].includes(e.key))zoom(['+','='].includes(e.key)?1.2:1/1.2);
    else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      const orbit=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      if(e.key==='ArrowLeft')orbit.theta-=.15;if(e.key==='ArrowRight')orbit.theta+=.15;
      if(e.key==='ArrowUp')orbit.phi-=.13;if(e.key==='ArrowDown')orbit.phi+=.13;
      orbit.phi=THREE.MathUtils.clamp(orbit.phi,controls.minPolarAngle,controls.maxPolarAngle);
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(orbit));controls.update();queue();
    }else return;
    e.preventDefault();
  });
  new ResizeObserver(resize).observe(host);
  resize();camera.updateMatrixWorld();draw();poster.classList.add('loaded');
}
