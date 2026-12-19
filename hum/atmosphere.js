// Image data lives in a local script so WebGL can use it even on file://.
const surfaces = new THREE.TextureLoader().load(matsImage);
const cloudscape = new THREE.TextureLoader().load(airImage);
surfaces.anisotropy = 4;
cloudscape.wrapS = THREE.RepeatWrapping;

// A single camera pass. Depth samples in opposite pairs suppress the
// false occlusion that a single neighbour produces on sloping surfaces.
function createLens(renderer) {
  const target = new THREE.WebGLRenderTarget(1,1);
  target.depthTexture = new THREE.DepthTexture(1,1);
  const size = new THREE.Vector2();
  const uniforms = {
    image:{value:target.texture}, depths:{value:target.depthTexture},
    size:{value:size}, clip:{value:new THREE.Vector2()}, seconds:{value:0}, exterior:{value:0}
  };
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const shader = new THREE.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D image, depths;
      uniform vec2 size,clip;
      uniform float seconds,exterior;
      float z(vec2 p){return clip.x*clip.y/(clip.y-texture2D(depths,p).r*(clip.y-clip.x));}
      float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){
        vec2 r=st-.5;
        vec2 uv=.5+r;
        vec3 c=texture2D(image,uv).rgb;
        float center=z(uv), occ=0.;
        vec3 spill=vec3(0.);
        float radius=clamp(.14*size.y/max(.1,center),2.,38.);
        for(int i=0;i<6;i++){
          float angle=float(i)*2.39996;
          vec2 axis=vec2(cos(angle),sin(angle))/size;
          if(exterior<.5 && center<16.){
            vec2 delta=axis*radius*(.18+.15*float(i));
            vec2 dz=center-vec2(z(uv+delta),z(uv-delta));
            vec2 weight=1.-smoothstep(vec2(.12),vec2(.6),abs(dz));
            occ+=clamp(dot(dz,weight)*14.-.06,0.,1.);
          }
          vec2 b=axis*(.006+.006*float(i))*size.y;
          spill+=max(texture2D(image,uv+b).rgb-.73,0.)+max(texture2D(image,uv-b).rgb-.73,0.);
        }
        c*=1.-occ*.063;
        c+=spill*mix(.102,.048,exterior);
        c=clamp((c-.34)*1.09+.34,0.,1.);
        vec3 shade=mix(vec3(.012,.018,.017),vec3(.018,.022,.032),exterior);
        c+=shade*(1.-c);
        c*=1.-.48*dot(r,r);
        c+=(grain(gl_FragCoord.xy+floor(seconds*24.))-.5)*.033;
        gl_FragColor=vec4(c,1.);
      }`
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader));
  return function capture(world,camera,now,exterior=false){
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x || target.height!==size.y)target.setSize(size.x,size.y);
    uniforms.clip.value.set(camera.near,camera.far);
    uniforms.seconds.value=now/1000; uniforms.exterior.value=exterior?1:0;
    renderer.setRenderTarget(target);
    renderer.render(world,camera);
    renderer.setRenderTarget(null);
    renderer.render(scene,eye);
  };
}
