attribute float extent;
attribute float opacity;
attribute float seed;
attribute vec3 tint;
uniform float viewport;
varying float vOpacity;
varying float vSeed;
varying vec3 vTint;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp(extent*viewport/max(1.0,-mv.z),1.0,256.0);
  vOpacity=opacity;
  vSeed=seed;
  vTint=tint;
}
