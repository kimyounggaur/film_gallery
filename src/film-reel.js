import * as THREE from 'three';

const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};

export function createFilmReel(pictures,films){
  const root=new THREE.Group(),ribbonGroup=new THREE.Group(),cartridge=new THREE.Group();
  root.add(ribbonGroup,cartridge);
  const materials=[],geometries=[],textures=[];
  const material=options=>{const m=new THREE.MeshPhongMaterial({...options,transparent:true});materials.push(m);return m;};
  const add=(geometry,mat,parent=cartridge)=>{geometries.push(geometry);const mesh=new THREE.Mesh(geometry,mat);parent.add(mesh);return mesh;};
  const black=material({color:0x191a19,shininess:95,specular:0x777777});
  const metal=material({color:0x2b2c2a,shininess:120,specular:0xaaaaaa});
  add(new THREE.CylinderGeometry(1.05,1.05,3.8,64),black);
  for(const sign of [-1,1]){
    const cap=add(new THREE.CylinderGeometry(1.12,1.12,.18,64),metal);cap.position.y=sign*1.94;
    const rim=add(new THREE.TorusGeometry(1.075,.035,8,64),metal);rim.rotation.x=Math.PI/2;rim.position.y=sign*1.91;
  }
  const axle=add(new THREE.CylinderGeometry(.39,.39,.38,32),black);axle.position.y=2.20;
  const slit=add(new THREE.BoxGeometry(.28,3.55,.32),black);slit.position.set(1.08,0,0);
  const label=document.createElement('canvas');label.width=512;label.height=1024;
  const c=label.getContext('2d');c.fillStyle='#151716';c.fillRect(0,0,512,1024);
  c.fillStyle='#d6aa52';c.fillRect(0,60,512,10);c.fillRect(0,920,512,10);
  c.fillStyle='#ecece3';c.font='700 142px "Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';c.fillText('필름',33,400);c.fillText('월',33,555);
  c.font='400 34px "Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';c.fillText('무성영화 기록관',38,625);
  c.fillStyle='#d6aa52';c.font='700 110px Manrope,sans-serif';c.fillText('20',37,790);
  c.fillStyle='#b7bbb3';c.font='400 28px "Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';c.fillText('영화 · 35밀리',38,844);
  const labelTexture=new THREE.CanvasTexture(label);labelTexture.colorSpace=THREE.SRGBColorSpace;textures.push(labelTexture);
  add(new THREE.CylinderGeometry(1.056,1.056,3.78,48,1,true,-1.0,2.0),material({map:labelTexture,shininess:35}));

  // A single continuous mesh, including real transparent sprocket holes.
  const atlas=document.createElement('canvas');atlas.width=2048;atlas.height=1400;
  const ac=atlas.getContext('2d');
  films.slice(0,20).forEach((film,i)=>{const x=i%4*512,y=Math.floor(i/4)*280;ac.fillStyle='#111';ac.fillRect(x,y,512,280);ac.drawImage(pictures.get(film.id).image,x,y,512,280);});
  const atlasTexture=new THREE.CanvasTexture(atlas);atlasTexture.colorSpace=THREE.SRGBColorSpace;atlasTexture.anisotropy=4;textures.push(atlasTexture);
  const segments=300,positions=new Float32Array((segments+1)*6),uvs=new Float32Array((segments+1)*4),indices=[];
  for(let i=0;i<=segments;i++){uvs.set([i/segments*3,0,i/segments*3,1],i*4);if(i<segments){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geometry.setIndex(indices);geometries.push(geometry);
  const ribbonMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,uniforms:{atlas:{value:atlasTexture},opacity:{value:1}},vertexShader:`varying vec2 vUv;varying vec3 n;varying vec3 eye;
  void main(){vUv=uv;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;gl_Position=projectionMatrix*p;}`,
  fragmentShader:`precision highp float;varying vec2 vUv;varying vec3 n;varying vec3 eye;uniform sampler2D atlas;uniform float opacity;
  void main(){vec2 f=vec2(fract(vUv.x),vUv.y);
   float holeX=abs(fract(vUv.x*8.)-.5),holeY=min(abs(f.y-.075),abs(f.y-.925));
   vec2 q=vec2(holeX-.27,holeY-.027);float hole=length(max(q,0.))+min(max(q.x,q.y),0.)-.012;
   if(hole<0.)discard;
   vec3 color=vec3(.016,.019,.017);
   if(f.x>.025&&f.x<.975&&f.y>.155&&f.y<.845){float id=mod(floor(vUv.x),20.);vec2 tile=vec2(mod(id,4.),4.-floor(id/4.));vec2 uv=(tile+vec2((f.x-.025)/.95,(f.y-.155)/.69))/vec2(4.,5.);color=texture2D(atlas,uv).rgb;}
   if((abs(f.y-.135)<.003||abs(f.y-.865)<.003))color=vec3(.40,.27,.08);
   vec3 normal=normalize(n);if(!gl_FrontFacing)normal=-normal;
   float light=.52+.48*abs(dot(normal,normalize(vec3(-.4,.7,1.))));
   float shine=pow(max(0.,dot(normal,normalize(normalize(eye)+normalize(vec3(-.6,.9,1.))))),45.);
   color=color*light+shine*.11;
   gl_FragColor=vec4(color,opacity);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`});materials.push(ribbonMaterial);
  const ribbon=new THREE.Mesh(geometry,ribbonMaterial);ribbon.frustumCulled=false;ribbonGroup.add(ribbon);
  const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(-5,8,10);root.add(key,new THREE.HemisphereLight(0xffffff,0x74716a,2.1));
  const point=new THREE.Vector3(),across=new THREE.Vector3(),tangent=new THREE.Vector3();
  function filmPath(d,r,out){
    const circumference=Math.PI*2*r;
    if(d>circumference-2.4){
      const beyond=d-circumference,t=clamp((beyond+2.4)/4.8),blend=t*t*t*(t*(t*6-15)+10);
      const a=beyond/r;
      return out.set(THREE.MathUtils.lerp(r*Math.sin(a),beyond,blend),r*.23*(1-Math.cos(a))*(1-blend),THREE.MathUtils.lerp(r*Math.cos(a),r,blend));
    }
    const a=d/r,t=clamp((d+2.4)/4.8),blend=t*t*t*(t*(t*6-15)+10);
    return out.set(THREE.MathUtils.lerp(d,r*Math.sin(a),blend),r*.23*(1-Math.cos(a))*blend,THREE.MathUtils.lerp(r,r*Math.cos(a),blend));
  }
  let previous=-1,lastSize='';
  function update(progress,sphereX,sphereY,radius,mobile){
    const size=[sphereX,sphereY,radius,mobile].join(',');
    if(previous===progress&&lastSize===size)return;previous=progress;lastSize=size;
    root.visible=progress<.84;if(!root.visible)return;
    const pull=ease(progress/.22),orbit=clamp((progress-.22)/.48),depart=clamp((progress-.70)/.14);
    const r=radius+.65,lead=radius*1.45+8.55;
    const travel=ease((progress-.22)/.18),scale=THREE.MathUtils.lerp(mobile?1.05:1.2,1,travel);
    root.scale.setScalar(scale);
    const openingX=(lead+1.06)*scale-(mobile?1:0)-ease((pull-.30)/.70)*lead*scale*.50;
    // Keep the opening ribbon clear of the introductory copy, then bring it
    // back to the sphere's equator as the copy fades away.
    const openingY=(mobile?1.8:-2)*(1-pull);
    root.position.set(sphereX+openingX*(1-travel),sphereY+openingY,0);
    cartridge.scale.setScalar(.95);cartridge.position.set(-lead-1.06,0,r);cartridge.rotation.set(.12,-.13,-.06);
    cartridge.visible=progress<.32;
    materials.forEach(m=>{if(m.uniforms)m.uniforms.opacity.value=1;else m.opacity=1-ease((progress-.22)/.10);});
    // Match orbit velocity at departure, then gently accelerate until the tail clears the viewport.
    const exitDistance=lead+radius*4+6,startVelocity=Math.PI*2*r/3.2*2.6;
    const departure=startVelocity*depart+(exitDistance-startVelocity)*depart*depart;
    const head=progress<.22?THREE.MathUtils.lerp(-lead+.7,0,pull):orbit*Math.PI*2*r+departure;
    const length=progress<.22?.7+pull*(lead-.7):lead;
    ribbonGroup.position.set(0,0,0);ribbonGroup.rotation.set(0,0,0);
    for(let i=0;i<=segments;i++){
      const d=head-length+i/segments*length;
      filmPath(d,r,point);filmPath(d+.001,r,tangent);tangent.sub(point).normalize();
      // Project the up vector onto the ribbon cross-section: no sudden edge twist.
      across.set(0,1,0).addScaledVector(tangent,-tangent.y).normalize();
      uvs[i*4]=uvs[i*4+2]=(d+lead-(progress>=.22?head:0))/1.9;
      for(let side=0;side<2;side++){
        const sign=side?1:-1,idx=i*6+side*3;
        positions[idx]=point.x+across.x*sign*.72;
        positions[idx+1]=point.y+across.y*sign*.72;
        positions[idx+2]=point.z+across.z*sign*.72;
      }
    }
    geometry.attributes.position.needsUpdate=true;geometry.attributes.uv.needsUpdate=true;geometry.computeVertexNormals();
  }
  return {root,update,getState:()=>({progress:previous,visible:root.visible}),dispose(){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}};
}
