import * as THREE from 'three';
import {createFilmReel} from './film-reel.js';

// Clear glass face with localized frosted bevels, refracted color, fine
// specular streaks and an instanced, physically thick translucent backing.
const vertex = `varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment = `
precision highp float;
varying vec2 vUv;
uniform sampler2D artwork;
uniform sampler2D frosted;
uniform sampler2D picture;
uniform float intro;
uniform float reveal;
uniform float hover;
uniform float angle;
uniform float solid;
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
float noise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
  if(reveal<.001)discard;
  vec2 p=(vUv-.5)*vec2(4.3,2.92);
  float d=box(p,vec2(2.15,1.46),.40);
  if(d>0.)discard;
  float edge=1.-smoothstep(.06,.25,-d);
  float bevel=1.-smoothstep(.02,.25,-d);
  vec2 uv=clamp((vUv-.038)/.924,.002,.998);
  vec2 refraction=normalize(p+vec2(.0001))*.048*bevel;
  vec3 photo=mix(texture2D(artwork,uv+refraction*.18).rgb,texture2D(picture,uv+refraction*.18).rgb,intro);
  vec3 refracted=texture2D(artwork,clamp(uv+refraction,.002,.998)).rgb;
  vec3 blurred=texture2D(frosted,clamp(uv+refraction,.002,.998)).rgb;
  // The reference has a clear face; diffusion belongs to the thick perimeter.
  float imageArea=smoothstep(.22,.34,vUv.y);
  vec3 pane=mix(photo,blurred,.022*imageArea);
  vec3 rim=mix(refracted,blurred,.46)*.76+vec3(.035,.045,.055);
  vec3 tint=mix(pane,rim,edge*.85);
  vec2 corner=sign(p)*max(abs(p)-vec2(1.75,1.06),vec2(.0001));
  vec2 outward=normalize(corner);
  vec3 edgeNormal=normalize(vec3(outward*.86,.50));
  vec3 lamp=normalize(vec3(-.65+sin(angle)*.18,.38,.61));
  float highlight=pow(max(0.,dot(edgeNormal,lamp)),7.);
  float opposite=pow(max(0.,dot(edgeNormal,normalize(vec3(.76,-.52,.38)))),20.);
  float lip=exp(-pow((d+.032)/.016,2.));
  float glint=exp(-pow((d+.10)/.032,2.));
  float inner=exp(-pow((d+.22)/.042,2.));
  tint+=vec3(.82,.91,1.)*(lip*(.025+highlight*.62)+glint*(highlight*.26+opposite*.09));
  tint-=inner*.065;
  float reflection=exp(-pow((p.x*.33+p.y-.95+angle*.35)/.22,2.));
  tint+=vec3(.79,.88,.96)*reflection*.023*imageArea;
  float fine=(noise(floor(vUv*vec2(768.,522.)))-.5);
  tint+=fine*(.0004*imageArea+.002*edge)+hover*.012;
  if(!gl_FrontFacing)tint*=mix(1.,.24,intro);
  tint=mix(tint,mix(photo,vec3(.23,.29,.34),edge),solid);
  gl_FragColor=vec4(tint,reveal*smoothstep(0.,.018,-d)*mix(1.,.89,edge*(1.-solid)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const mod=(a,b)=>((a%b)+b)%b;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const W=4.3,H=2.92;
const backingVertex=`varying vec3 vNormal;varying vec3 vView;
void main(){mat4 transform=modelViewMatrix*instanceMatrix;vec4 point=transform*vec4(position,1.);vNormal=mat3(transform)*normal;vView=-point.xyz;gl_Position=projectionMatrix*point;}`;
const backingFragment=`varying vec3 vNormal;varying vec3 vView;uniform float opacity;
void main(){vec3 n=normalize(vNormal);float side=pow(1.-abs(dot(n,normalize(vView))),2.);float diffuse=.45+.45*max(0.,dot(n,normalize(vec3(-.5,.7,1.))));gl_FragColor=vec4(vec3(.14,.20,.26)*diffuse+side*.06,min(1.,opacity+side*.14));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

function makeTexture(film,img){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=522;
  const c=canvas.getContext('2d');c.scale(.75,.75);
  c.fillStyle='#222b32';c.fillRect(0,0,1024,696);
  if(img){
    const scale=Math.max(1024/img.naturalWidth,696/img.naturalHeight);
    const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    c.drawImage(img,(1024-w)/2,(696-h)*.34,w,h);
  }
  const clean=document.createElement('canvas');clean.width=768;clean.height=522;clean.getContext('2d').drawImage(canvas,0,0);
  const picture=new THREE.CanvasTexture(clean);picture.colorSpace=THREE.SRGBColorSpace;
  const shade=c.createLinearGradient(0,245,0,696);
  shade.addColorStop(0,'rgba(6,10,16,0)');shade.addColorStop(.58,'rgba(6,10,16,.36)');shade.addColorStop(1,'rgba(6,10,16,.96)');
  c.fillStyle=shade;c.fillRect(0,0,1024,696);
  c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=1.4;c.beginPath();c.moveTo(69,505);c.lineTo(955,505);c.stroke();
  c.fillStyle='#fff';c.font='500 58px "Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';c.fillText(film.ko,69,578,860);
  c.fillStyle='#d4d9dd';c.font='400 27px "Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  let director=film.director;while(c.measureText(director).width>650)director=director.slice(0,-2)+'…';
  c.fillText(director,70,624);c.textAlign='right';c.fillText(`${film.year}년`,955,624);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const fog=document.createElement('canvas');fog.width=384;fog.height=261;
  const fc=fog.getContext('2d');
  // Overscan avoids transparent dark seams at the blurred image boundary.
  fc.filter='blur(9px)';fc.drawImage(canvas,-12,-9,408,279);
  const frosted=new THREE.CanvasTexture(fog);frosted.colorSpace=THREE.SRGBColorSpace;
  return {texture,frosted,picture};
}

function glassBacking(){
  const shape=new THREE.Shape(),x=-W/2,y=-H/2,r=.40;
  shape.moveTo(x+r,y);shape.lineTo(x+W-r,y);shape.quadraticCurveTo(x+W,y,x+W,y+r);
  shape.lineTo(x+W,y+H-r);shape.quadraticCurveTo(x+W,y+H,x+W-r,y+H);
  shape.lineTo(x+r,y+H);shape.quadraticCurveTo(x,y+H,x,y+H-r);
  shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.24,bevelEnabled:true,bevelThickness:.045,bevelSize:.04,bevelSegments:2,steps:1,curveSegments:4});
  geometry.translate(0,0,-.30);
  return geometry;
}

export async function createWall(element,films,onOpen,onEntered=()=>{},onReturned=()=>{}){
  let R=28,DX=.17,DY=.12,span=15,verticalRadius=30;
  const canvas=element.querySelector('canvas');
  const captureMode=new URLSearchParams(location.search).has('capture');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:captureMode});
  renderer.setClearColor(0x0c1015,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene(),group=new THREE.Group();scene.add(group);
  const camera=new THREE.PerspectiveCamera(42,1,.1,100);camera.position.set(0,0,17);
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const motion=matchMedia('(prefers-reduced-motion: reduce)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)');
  const textures=new Map();const failed=[];
  await document.fonts.ready;
  const loadImage=img=>new Promise((resolve,reject)=>{
    if(img.complete&&img.naturalWidth){resolve();return;}
    img.onload=resolve;img.onerror=reject;
  });
  await Promise.all(films.map(async film=>{
    const img=new Image();img.decoding='async';img.src=film.thumbnail||film.image;
    try{await loadImage(img);textures.set(film.id,makeTexture(film,img));}
    catch{textures.set(film.id,makeTexture(film,null));failed.push(film.id);}
  }));
  const reel=createFilmReel(new Map([...textures].map(([id,t])=>[id,t.picture])),films);scene.add(reel.root);
  const geometry=new THREE.PlaneGeometry(W,H,1,1);
  const cards=[];
  for(let row=-6;row<=6;row++)for(let col=-8;col<=8;col++){
    const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,side:THREE.DoubleSide,uniforms:{reveal:{value:0},intro:{value:1},picture:{value:null},artwork:{value:null},frosted:{value:null},hover:{value:0},angle:{value:0},solid:{value:transparency.matches?1:0}}});
    const mesh=new THREE.Mesh(geometry,material);mesh.userData={row,col,film:null};group.add(mesh);cards.push(mesh);
  }
  const backingGeometry=glassBacking();
  const backingMaterial=new THREE.ShaderMaterial({vertexShader:backingVertex,fragmentShader:backingFragment,uniforms:{opacity:{value:transparency.matches?1:.20}},transparent:true,depthWrite:false});
  const backs=new THREE.InstancedMesh(backingGeometry,backingMaterial,cards.length);backs.frustumCulled=false;group.add(backs);
  cards.forEach(c=>c.renderOrder=1);
  const hiddenMatrix=new THREE.Matrix4().makeScale(0,0,0);
  let items=films,x=.05,y=.02,vx=0,vy=0,wheelX=0,wheelY=0,drag=null,hovered=null,raf=0,lastTime=0,enabled=true,disposed=false;
  let transition=1,frameCount=0,previousX=x,previousY=y;
  let intro=true,progress=0,progressTarget=0,spin=.35,paused=false,autoplay=false,sphereRadius=3.8,sphereX=4,sphereY=0;
  const spherePosition=new THREE.Vector3(),sphereRotation=new THREE.Quaternion(),sphereEuler=new THREE.Euler(0,0,0,'YXZ');
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  function spinning(){return intro&&progress>=.24&&progress<=.8401&&progressTarget<=.84&&(autoplay||progress>=.8399)&&!motion.matches&&!paused;}
  function scrollIntoGallery(delta){if(intro&&progress>=.839&&delta>0){progressTarget=1;autoplay=true;wake();}}
  function returnToSphere(){
    if(intro||!items.length)return;
    if(drag){const id=drag.id;drag=null;if(element.hasPointerCapture(id))element.releasePointerCapture(id);element.classList.remove('dragging');}
    clearMotion();hovered=null;spin=x*(Math.PI*2/17)/DX;
    intro=true;progress=motion.matches?.84:1;progressTarget=.84;autoplay=false;paused=motion.matches;
    onReturned();wake();
  }
  function advance(amount){if(!intro)return;if(motion.matches&&amount>0){finishIntro();return;}progressTarget=clamp(progressTarget+amount,0,1);wake();}
  function finishIntro(){intro=false;progress=progressTarget=1;reel.root.visible=false;clearMotion();onEntered();wake();}
  const abort=new AbortController(),opts={signal:abort.signal};
  function wake(){if(!raf&&enabled&&!disposed&&!document.hidden)raf=requestAnimationFrame(frame);}
  function resize(){
    const {width,height}=element.getBoundingClientRect();if(!width||!height)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.7,Math.sqrt(2400000/(width*height))));renderer.setSize(width,height,false);
    camera.aspect=width/height;
    // Two curved axes, with sufficient overscan to stay fullscreen in portrait.
    const worldWidth=width<650?10.8:width<1000?17:24;
    span=worldWidth/camera.aspect;
    R=width<650?12:28;verticalRadius=width<650?44:30;DX=4.76/R;DY=3.36/R;
    sphereRadius=Math.min(span*.36,worldWidth*(width<700?.43:.36));sphereX=0;sphereY=0;
    if(intro){x=spin*DX/(Math.PI*2/17);previousX=x;}
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(span/34));camera.updateProjectionMatrix();wake();
  }
  function layout(dt){
    const baseCol=Math.round(-x/DX),baseRow=Math.round(-y/DY);
    let active=false;
    const morph=intro?smooth((progress-.86)/.14):1;
    const reveal=intro?smooth((progress-.24)/.54):1;
    reel.update(intro?progress:1,sphereX,sphereY,sphereRadius,element.clientWidth<700);
    group.visible=reveal>0;
    const dark=intro?smooth((progress-.18)/.44):1;
    renderer.setClearColor(new THREE.Color(0xe8e6e0).lerp(new THREE.Color(0x0c1015),dark),1);
    backingMaterial.uniforms.opacity.value=(transparency.matches?1:.20)*reveal;
    for(let slot=0;slot<cards.length;slot++){
      const card=cards[slot];
      const {col,row}=card.userData;
      const logicalCol=col+baseCol,logicalRow=row+baseRow;
      const a=logicalCol*DX+x,b=logicalRow*DY+y;
      const n=items.length;
      // Small filtered collections are displayed once, instead of multiplying one result.
      const small=n<=6;
      card.visible=n>0&&(intro||(small?(row===0&&col>=-Math.floor(n/2)&&col<n-Math.floor(n/2)):Math.abs(a)<1.48));
      if(!card.visible){backs.setMatrixAt(slot,hiddenMatrix);continue;}
      const index=!intro&&small?col+Math.floor(n/2):mod(logicalCol+logicalRow*7,n);
      const film=items[index];card.userData.film=film;
      const mat=card.material;
      const sweep=clamp((progress-.24)/.46,0,1);
      const cardReveal=intro?smooth((sweep*1.2-mod(logicalCol*Math.PI*2/17+spin,Math.PI*2)/(Math.PI*2))/.2):1;
      const texture=textures.get(film.id);
      mat.uniforms.picture.value=texture.picture;mat.uniforms.intro.value=intro?1-morph:0;mat.uniforms.reveal.value=cardReveal;mat.uniforms.artwork.value=texture.texture;mat.uniforms.frosted.value=texture.frosted;
      const target=hovered===card?1:0;
      mat.uniforms.hover.value=motion.matches?target:mat.uniforms.hover.value+(target-mat.uniforms.hover.value)*Math.min(1,dt*12);
      if(Math.abs(target-mat.uniforms.hover.value)>.004)active=true;
      const aa=small?col*DX+x:a,bb=small?y:b;
      const vertical=bb*R;
      card.position.set(R*Math.sin(aa),vertical,R*(Math.cos(aa)-1)-vertical*vertical/(2*verticalRadius)+mat.uniforms.hover.value*.18);
      card.rotation.set(-Math.atan(vertical/verticalRadius),aa,0,'YXZ');mat.uniforms.angle.value=aa+bb;
      card.scale.setScalar(.94+transition*.06);
      if(intro){
        const latitude=row*.224,longitude=logicalCol*Math.PI*2/17+spin;
        const ring=Math.cos(latitude),size=sphereRadius/3.8*.235;
        spherePosition.set(sphereX+Math.sin(longitude)*ring*sphereRadius,sphereY+Math.sin(latitude)*sphereRadius,Math.cos(longitude)*ring*sphereRadius);
        // Each card keeps its identity while the closed sphere opens into a wide surface.
        sphereRotation.setFromEuler(sphereEuler.set(-latitude,longitude,0,'YXZ'));
        card.position.lerpVectors(spherePosition,card.position,morph);
        card.quaternion.slerpQuaternions(sphereRotation,card.quaternion,morph);
        card.scale.set(THREE.MathUtils.lerp(size*Math.max(.27,ring),1,morph),THREE.MathUtils.lerp(size,1,morph),THREE.MathUtils.lerp(size,1,morph));
      }
      card.updateMatrix();backs.setMatrixAt(slot,cardReveal>.35?card.matrix:hiddenMatrix);
    }
    backs.instanceMatrix.needsUpdate=true;
    return active;
  }
  function clearMotion(){
    vx=vy=wheelX=wheelY=0;previousX=x;previousY=y;
    group.rotation.set(0,0,0);
  }
  function updateTilt(dt){
    // Measure actual movement, so a held, stationary pointer also returns upright.
    const speedX=clamp((x-previousX)/dt,-1.4,1.4);
    const speedY=clamp((y-previousY)/dt,-1.4,1.4);
    previousX=x;previousY=y;
    const targets=motion.matches?[0,0,0]:[-speedY*.045,speedX*.045,-speedX*.035];
    const blend=1-Math.exp(-10*dt);
    let active=false;
    ['x','y','z'].forEach((axis,i)=>{
      let value=group.rotation[axis]+(targets[i]-group.rotation[axis])*blend;
      if(motion.matches||Math.abs(value)<.00008&&Math.abs(targets[i])<.00008)value=0;
      group.rotation[axis]=value;active ||= value!==0;
    });
    return active;
  }
  function frame(time){
    raf=0;const dt=Math.min(.035,Math.max(.008,(time-lastTime)/1000||.016));lastTime=time;
    if(intro){
      if(spinning())spin+=dt*.145;
      x=spin*DX/(Math.PI*2/17);previousX=x;
      if(autoplay)progress=Math.min(progressTarget,progress+dt*(progress<.22?.22/2.5:progress<.70?.48/3.2:progress<.84?.14/2.6:.10));
      else progress+=(progressTarget-progress)*(1-Math.exp(-7*dt));
      if(progressTarget===.84&&Math.abs(progress-.84)<.0001)progress=.84;
      if(progressTarget===1&&(motion.matches||progress>.998))finishIntro();
      const ready=progress>=.839;
      const copy=document.querySelector('.sphere-copy'),next=document.getElementById('reel-next');
      const opacity=1-smooth((progress-.06)/.16);
      document.body.style.setProperty('--entry-fade',String(opacity));
      document.body.classList.toggle('sphere-revealed',progress>.40);
      document.getElementById('reel-stage').textContent=progress<.22?'필름 펼치기':progress<.70?'영화 세계를 도는 필름':progress<.84?'필름이 스치는 순간':'아래로 밀어 영화관에 입장하세요';
      document.getElementById('explore').firstChild.textContent=ready?'영화관 둘러보기 ':autoplay?'재생 멈추기 ':'계속 재생 ';
      next.hidden=opacity>.5;
      next.textContent=ready?'영화관 입장 ↗':autoplay?'재생 멈추기':'계속 재생 ↗';
      const pause=document.getElementById('reel-pause');pause.hidden=!ready;pause.textContent=paused?'회전 계속하기':'회전 멈추기';
      document.querySelector('.sphere-hint').textContent=ready?'아래로 밀어 전체 화면 포스터 월을 열어 보세요.':'필름이 한 바퀴 돌며 영화의 세계를 깨웁니다.';
      if(opacity<.2&&copy.contains(document.activeElement))next.focus({preventScroll:true});
      if(next.hidden&&document.activeElement===next)document.getElementById('explore').focus({preventScroll:true});
      copy.inert=opacity<.2;
    }
    if(!drag&&!motion.matches){x+=vx*dt;y+=vy*dt;const decay=Math.exp(-5.5*dt);vx*=decay;vy*=decay;if(Math.abs(vx)+Math.abs(vy)<.003)vx=vy=0;}
    const wheelStep=motion.matches?1:1-Math.exp(-22*dt);
    x+=wheelX*wheelStep;y+=wheelY*wheelStep;wheelX*=1-wheelStep;wheelY*=1-wheelStep;
    if(Math.abs(wheelX)+Math.abs(wheelY)<.00001)wheelX=wheelY=0;
    if(items.length<=6){x=clamp(x,-Math.max(0,(items.length-2)*DX/2),Math.max(0,(items.length-2)*DX/2));y=clamp(y,-.18,.18);}
    transition=Math.min(1,transition+dt*3);
    const tilting=updateTilt(dt),anim=layout(dt);renderer.render(scene,camera);frameCount++;
    if((intro&&(spinning()||Math.abs(progressTarget-progress)>.0001))||tilting||anim||transition<1||(!drag&&Math.abs(vx)+Math.abs(vy)>.003)||wheelX||wheelY)wake();
  }
  function hit(clientX,clientY){
    const r=element.getBoundingClientRect();pointer.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects(cards).find(h=>{
      if(!h.object.visible)return false;
      const px=Math.abs((h.uv.x-.5)*W)-(W/2-.4),py=Math.abs((h.uv.y-.5)*H)-(H/2-.4);
      return Math.hypot(Math.max(px,0),Math.max(py,0))<=.4;
    })?.object||null;
  }
  const factor=()=>span/(element.clientHeight*R);
  // Convert screen-space movement into the tilted wall's local axes, so even
  // straight vertical gestures stay vertical on screen, without axis locking.
  function screenDelta(dx,dy){
    const c=Math.cos(group.rotation.z),s=Math.sin(group.rotation.z),f=factor();
    return {x:(dx*c-dy*s)*f,y:(-dx*s-dy*c)*f};
  }
  element.addEventListener('pointerdown',e=>{
    if(intro||e.button!==0||!items.length)return;
    element.focus({preventScroll:true});element.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,time:e.timeStamp,moved:false};vx=vy=wheelX=wheelY=0;hovered=null;
    element.classList.add('dragging');wake();
  },opts);
  element.addEventListener('pointermove',e=>{
    if(intro)return;
    if(!drag){hovered=e.pointerType==='mouse'?hit(e.clientX,e.clientY):null;element.style.cursor=hovered?'pointer':'';wake();return;}
    if(drag.id!==e.pointerId)return;
    const now=e.timeStamp,dt=Math.max(.008,(now-drag.time)/1000),delta=screenDelta(e.clientX-drag.x,e.clientY-drag.y);
    x+=delta.x;y+=delta.y;
    vx=vx*.35+clamp(delta.x/dt,-1.8,1.8)*.65;vy=vy*.35+clamp(delta.y/dt,-1.8,1.8)*.65;
    drag.moved ||= Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>6;
    Object.assign(drag,{x:e.clientX,y:e.clientY,time:now});wake();
  },opts);
  function release(e){
    if(!drag||e.pointerId!==drag.id)return;
    const open=e.type==='pointerup'&&!drag.moved;
    const idle=Math.max(0,(e.timeStamp-drag.time)/1000),fade=Math.exp(-12*idle);
    vx*=fade;vy*=fade;
    if(motion.matches||idle>.4)vx=vy=0;
    drag=null;element.classList.remove('dragging');element.style.cursor='';
    if(element.hasPointerCapture(e.pointerId))element.releasePointerCapture(e.pointerId);
    if(open){const card=hit(e.clientX,e.clientY);if(card)onOpen(card.userData.film,element);}
    wake();
  }
  element.addEventListener('pointerup',release,opts);element.addEventListener('pointercancel',release,opts);element.addEventListener('lostpointercapture',release,opts);
  element.addEventListener('pointerleave',()=>{hovered=null;wake();},opts);
  element.addEventListener('wheel',e=>{
    if(e.ctrlKey){e.preventDefault();if(e.deltaY>0)returnToSphere();return;}e.preventDefault();
    if(intro){scrollIntoGallery(e.deltaY);return;}
    const unit=e.deltaMode===1?16:e.deltaMode===2?element.clientHeight:1;
    let dx=e.deltaX*unit,dy=e.deltaY*unit;
    if(e.shiftKey&&Math.abs(dx)<.01){dx=dy;dy=0;}
    const length=Math.hypot(dx,dy),scale=length>180?180/length:1;
    const delta=screenDelta(-dx*scale,-dy*scale);
    wheelX+=delta.x;wheelY+=delta.y;vx=vy=0;hovered=null;wake();
  },{...opts,passive:false});
  element.addEventListener('keydown',e=>{
    if(intro){if(['ArrowDown','PageDown',' ','Enter'].includes(e.key)){e.preventDefault();scrollIntoGallery(1);}return;}
    const keys={ArrowLeft:[DX,0],ArrowRight:[-DX,0],ArrowUp:[0,-DY],ArrowDown:[0,DY]};
    if(keys[e.key]){e.preventDefault();x+=keys[e.key][0];y+=keys[e.key][1];vx=vy=wheelX=wheelY=0;wake();}
    if(e.key==='Enter'){e.preventDefault();const c=cards.filter(c=>c.visible).sort((a,b)=>a.position.lengthSq()-b.position.lengthSq())[0];if(c)onOpen(c.userData.film,element);}
    if(e.key==='Home'){e.preventDefault();reset();}
  },opts);
  function reset(){x=intro?spin*DX/(Math.PI*2/17):.05;y=.02;clearMotion();hovered=null;wake();}
  const observer=new ResizeObserver(resize);observer.observe(element);
  motion.addEventListener('change',()=>{clearMotion();wake();},opts);
  transparency.addEventListener('change',()=>{cards.forEach(c=>c.material.uniforms.solid.value=transparency.matches?1:0);backingMaterial.uniforms.opacity.value=transparency.matches?1:.20;wake();},opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;clearMotion();}else wake();},opts);
  resize();
  // Paint a complete first frame before the page announces scene readiness.
  layout(0);renderer.render(scene,camera);frameCount++;
  return {
    failed,
    enter(){if(motion.matches){finishIntro();return;}if(autoplay&&progress<.839){progressTarget=progress;autoplay=false;}else{progressTarget=progress<.839?.84:1;autoplay=true;}wake();},
    startIntro(){if(motion.matches){finishIntro();return;}progress=0;progressTarget=.84;autoplay=true;wake();},
    rewind(){if(intro){progress=0;progressTarget=.84;spin=.35;paused=false;autoplay=true;wake();}},
    toggleSpin(){paused=!paused;wake();},
    skipIntro(){if(intro)finishIntro();},
    advance,
    scrollIntoGallery,
    returnToSphere,
    pauseSpin(value){paused=value;wake();},
    setFilms(next){items=next;transition=motion.matches?1:0;reset();},
    reset,
    enable(value){enabled=value;if(value){resize();wake();}else{cancelAnimationFrame(raf);raf=0;clearMotion();}},
    getState(){return {intro,progress,progressTarget,spin,paused,autoplay,reel:reel.getState(),x,y,tilt:[group.rotation.x,group.rotation.y,group.rotation.z],velocity:[vx,vy],pendingWheel:[wheelX,wheelY],frameCount,reducedMotion:motion.matches,visible:cards.filter(c=>c.visible).length,filmCount:items.length,rendering:!!raf,failed,drawCalls:renderer.info.render.calls};},
    dispose(){disposed=true;abort.abort();observer.disconnect();cancelAnimationFrame(raf);geometry.dispose();reel.dispose();backingGeometry.dispose();backingMaterial.dispose();cards.forEach(c=>c.material.dispose());textures.forEach(t=>{t.texture.dispose();t.frosted.dispose();t.picture.dispose();});renderer.dispose();}
  };
}
