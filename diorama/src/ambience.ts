import * as THREE from 'three'
import { type IslandShape } from './island'
import { uniforms } from './materials'
import { createRandom, lerp } from './random'

const FIREFLIES = 60
const MOTHS = 4

const FIREFLY_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uPixelScale;
uniform float uRain;
uniform float uSnow;
attribute vec4 aSeed;
varying float vGlow;
void main() {
  float t = uTime * mix(0.12, 0.3, aSeed.x);
  vec3 p = position + vec3(
    sin(t * 2.1 + aSeed.y * 6.3) * 0.9,
    sin(t * 3.3 + aSeed.z * 6.3) * 0.35,
    cos(t * 1.7 + aSeed.w * 6.3) * 0.9);
  vGlow = pow(0.5 + 0.5 * sin(uTime * mix(0.6, 1.6, aSeed.z) + aSeed.y * 6.3), 2.0) * (1.0 - 0.85 * uRain) * (1.0 - 0.6 * uSnow);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPixelScale * mix(0.22, 0.42, aSeed.w) / -mv.z;
}`

const FIREFLY_FRAGMENT = /* glsl */ `
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.28, 0.0, d) * 5.0;
  float halo = pow(max(0.0, 1.0 - d), 2.5) * 0.7;
  gl_FragColor = vec4(vec3(1.0, 0.78, 0.32) * (core + halo) * vGlow, 1.0);
}`

/** 萤火虫与白蛾，纯装饰。 */
export class Ambience {
  private readonly pixelScale = { value: 1000 }
  private readonly fireflies: THREE.Points
  private readonly moths = Array.from({ length: MOTHS }, createMoth)

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uRain: uniforms.uRain, uSnow: uniforms.uSnow, uPixelScale: this.pixelScale },
      vertexShader: FIREFLY_VERTEX,
      fragmentShader: FIREFLY_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.fireflies = new THREE.Points(new THREE.BufferGeometry(), material)
    this.fireflies.frustumCulled = false
    scene.add(this.fireflies, ...this.moths)
  }

  rebuild(shape: IslandShape) {
    const random = createRandom(shape.seed + 17)
    const positions: number[] = []
    const seeds: number[] = []
    for (let i = 0; i < FIREFLIES; i++) {
      const [x, z] = shape.pointAt(random() * Math.PI * 2, lerp(0.35, 1.08, Math.sqrt(random())))
      positions.push(x, lerp(0.5, 2.3, random() * random()), z)
      seeds.push(random(), random(), random(), random())
    }
    this.fireflies.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    this.fireflies.geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4))
  }

  resize(pixelScale: number) {
    this.pixelScale.value = pixelScale
  }

  update(time: number) {
    this.moths.forEach((moth, i) => {
      const t = time * 0.32 + i * 9.7
      const x = Math.sin(t * 1.1 + i) * 4.6 + Math.sin(t * 2.7) * 0.8
      const z = Math.cos(t * 0.8 + i * 2) * 3.2 + Math.cos(t * 3.1) * 0.6
      const y = 1.3 + Math.sin(t * 3.7) * 0.35
      moth.lookAt(x, y, z)
      moth.position.set(x, y, z)
      const flap = Math.sin(time * 17 + i * 2) * 0.95
      moth.children[0].rotation.z = flap
      moth.children[1].rotation.z = -flap
    })
  }
}

function createMoth() {
  const moth = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color: '#f4f1e4', side: THREE.DoubleSide })
  for (const sign of [-1, 1]) {
    const wing = new THREE.BufferGeometry()
    wing.setAttribute('position', new THREE.Float32BufferAttribute(
      [0, 0, 0.07, sign * 0.13, 0, 0.1, sign * 0.09, 0, -0.08, 0, 0, 0.07, sign * 0.09, 0, -0.08, 0, 0, -0.04], 3))
    moth.add(new THREE.Mesh(wing, material))
  }
  return moth
}
