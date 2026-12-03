// GLSL shaders for the map. Province colours live in small data textures (one texel per province),
// so recolouring a province (new owner, hover, selection) only updates a few bytes, never the mesh.

export const FILL_VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
in float aProvince;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

uniform sampler2D uOwnerTex;
uniform sampler2D uCtrlTex;
uniform sampler2D uStateTex;
uniform float uTexWidth;

flat out vec4 vOwner;
flat out vec4 vCtrl;
flat out vec4 vState;

void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  int id = int(aProvince + 0.5);
  int w = int(uTexWidth);
  ivec2 tc = ivec2(id - (id / w) * w, id / w);
  vOwner = texelFetch(uOwnerTex, tc, 0);
  vCtrl = texelFetch(uCtrlTex, tc, 0);
  vState = texelFetch(uStateTex, tc, 0);
}
`;

export const FILL_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

flat in vec4 vOwner;
flat in vec4 vCtrl;
flat in vec4 vState;

uniform float uDimOthers;
uniform float uPixelRatio;

out vec4 fragColor;

void main() {
  vec3 c = vOwner.rgb;
  // Occupied provinces: diagonal stripes in the controller's colour.
  if (vState.b > 0.5) {
    float s = mod((gl_FragCoord.x + gl_FragCoord.y) / uPixelRatio, 10.0);
    if (s < 4.0) c = vCtrl.rgb;
  }
  float selected = vState.g;
  float hover = vState.r;
  // Dim the rest of the world while a country is selected (country picker).
  c *= mix(1.0, 0.55, uDimOthers * (1.0 - selected));
  c = mix(c, vec3(1.0), selected * 0.16);
  c = mix(c, vec3(1.0), hover * 0.22);
  fragColor = vec4(c, 1.0);
}
`;

export const LINE_VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aNormal;

uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

uniform float uHalfWidth;  // in screen pixels
uniform float uPixelSize;  // map units per screen pixel (1 / zoom)

void main() {
  vec2 p = aPosition + aNormal * uHalfWidth * uPixelSize;
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(p, 1.0)).xy, 0.0, 1.0);
}
`;

export const LINE_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
uniform vec4 uLineColor;
out vec4 fragColor;
void main() {
  fragColor = vec4(uLineColor.rgb * uLineColor.a, uLineColor.a);
}
`;
