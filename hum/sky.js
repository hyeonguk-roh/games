// The sky is only a background. The roof and all its structures are in
// the same voxel world, depth buffer and camera as the rooms below.
function skyBackdrop(scene,panorama){
  const uniforms={panorama:{value:panorama},time:{value:0},haze:{value:new THREE.Color()}};
  const sky=new THREE.Mesh(new THREE.BoxGeometry(75,75,75),new THREE.ShaderMaterial({
    uniforms,side:THREE.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
    fragmentShader:`uniform sampler2D panorama;uniform float time;uniform vec3 haze;varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(.84+atan(d.x,d.z)/6.283185+time*.0006,.5+asin(clamp(d.y,-1.,1.))/3.141593);
        vec3 col=texture2D(panorama,uv).rgb;
        gl_FragColor=vec4(mix(haze,col,smoothstep(-.03,.16,d.y)),1.);
      }`
  }));
  sky.renderOrder=-100;sky.frustumCulled=false;scene.add(sky);
  return (camera,height,now,haze)=>{
    sky.visible=height>9;
    sky.position.copy(camera.position);
    uniforms.time.value=now*.001;uniforms.haze.value.copy(haze);
  };
}
