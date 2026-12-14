varying float vOpacity;
varying float vSeed;
varying vec3 vTint;
uniform vec3 lightTint;
float hash(vec2 uv){return fract(sin(dot(uv,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 x){
  vec2 i=floor(x),f=fract(x);
  vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
}
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float a=vSeed*6.28318;
  p=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  float n=noise(p*3.+vSeed*17.)*.60+noise(p*8.-vSeed*28.)*.26+noise(p*16.)*.14;
  float edge=smoothstep(.02,.95,1.-length(p)*1.09+(n-.55)*.31);
  float density=edge*mix(.39,1.,n);
  vec3 tint=vTint*lightTint*mix(.62,1.15,gl_PointCoord.y*.72+n*.28);
  gl_FragColor=vec4(tint,vOpacity*density);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
