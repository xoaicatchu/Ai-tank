import Phaser from 'phaser';
/** Post effect that bends the picture: around a black hole (strength > 0) or along the front of a pressure wave (strength < 0). Only attached while one is there, on High and Ultra. */
const frag = `
precision mediump float;
uniform sampler2D uMainSampler; uniform vec2 uCenter; uniform float uRadius; uniform float uStrength; uniform float uAspect;
varying vec2 outTexCoord;
void main(){
  vec2 d = outTexCoord - uCenter; d.x *= uAspect;
  float l = length(d); vec2 uv = outTexCoord;
  if (uStrength < 0.0) {
    float w = 0.09, q = (l - uRadius) / w;
    if (abs(q) < 1.0) { vec2 o = d / max(l, 0.0001) * (1.0 - q * q) * q * 0.03 * -uStrength; o.x /= uAspect; uv += o; }
  } else if (l < uRadius && l > 0.0001) {
    float k = 1.0 - l / uRadius; float a = k * k * 2.6 * uStrength;
    mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 q = m * d * (1.0 - 0.45 * k * uStrength); q.x /= uAspect; uv = uCenter + q;
  }
  float k = max(uStrength, 0.0);
  vec4 c = texture2D(uMainSampler, uv);
  gl_FragColor = vec4(c.rgb * (1.0 - 0.3 * k * smoothstep(uRadius, 0.0, l)), c.a);
}`;
export class LensPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  cx = 0.5; cy = 0.5; radius = 0; strength = 0;
  constructor(game: Phaser.Game) { super({ game, name: 'Lens', fragShader: frag }); }
  onPreRender() { this.set2f('uCenter', this.cx, 1 - this.cy); this.set1f('uRadius', Math.max(0.001, this.radius)); this.set1f('uStrength', this.strength); this.set1f('uAspect', this.renderer.width / this.renderer.height); }
}
