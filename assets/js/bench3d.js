/**
 * Full-bleed Interactive 3D WebGL Optical Prism Dispersion Chamber (Three.js + Custom GLSL).
 *
 * Optical Polish Architecture (Zero hard polygon edges, zero flat sticker meshes):
 * 1. Continuous GLSL volumetric incoming white laser beam (Gaussian core + atmospheric halo + gentle phase flow)
 * 2. Flint-glass chromatic Fresnel prism with multi-layer volumetric internal rainbow caustic
 * 3. 8 true-3D dual-plane volumetric spectral laser rays with real-time `uReveal` growth during DISPERSE replay
 * 4. 280 feathered GLSL Fraunhofer optical light filaments (silky tapered luminescence, zero rigid rectangular card edges)
 * 5. Travelling-pulse GLSL 3D harmonic energy arcs + Airy-disc radial diffraction ripples on secondary bands
 * 6. Incandescent Gaussian optical wavefront arc + 8 wavelength-matched intersection sparks during DISPERSE replay
 */
window.OmniSpectralBench3D = class OmniSpectralBench3D {
  constructor(containerEl, overlayEl, tooltipEl, atlas, callbacks) {
    this.container = containerEl;
    this.overlayEl = overlayEl;
    this.tooltipEl = tooltipEl;
    this.atlas = atlas;
    this.cb = callbacks;

    this.lang = "en";
    this.theme = "dark";
    this.formation = "timeline"; // timeline | intensity | ring
    this.isolatedBand = null;
    this.selectedLogin = atlas.people[0].login;
    this.hoveredLogin = null;
    this.cardOpen = true;

    this.replay = {
      active: false,
      playing: false,
      day: atlas.meta.totalDays,
      durationSec: 12,
      lastTs: 0,
    };

    // Smooth damped spherical camera state
    this.camState = {
      yaw: -0.28,
      pitch: 0.48,
      radius: 64,
      tx: 3.8,
      ty: 0.0,
      tz: 0,
    };
    this.camTarget = { ...this.camState };
    this.userDragging = false;
    this.dragMoved = false;
    this.lastPointer = { x: 0, y: 0 };
    this.activePointers = new Map();
    this.pinchDist = 0;
    this.autoSway = true;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2(-9, -9);
    this.pointerPx = { x: 0, y: 0, inside: false };

    this.pulseAge = 1;
    this.uniformTime = { value: 0 };
    this.uniformPaper = { value: 0 };

    // Slightly brightened indigo/violet hues in dark mode so all 8 rays read clearly with equal presence
    this.darkBandBoost = [
      "#FF5A5A", // 656.3 Pipeline & Serving
      "#FF9238", // 610.2 Omni & Unified Models
      "#FACC15", // 589.6 Speech, TTS/ASR & Kernels
      "#34D399", // 546.1 Apple MLX
      "#22D3EE", // 501.8 Multi-HW & Router
      "#60A5FA", // 486.1 Voxt Ecosystem
      "#9D9BFF", // 434.0 Tests, Bench & CI
      "#D896FF", // 410.2 Docs & Playground
    ];

    this._initScene();
    this._buildAtmosphereDome();
    this._buildObsidianFloor();
    this._buildPrismAndBeam();
    this._buildSpectralRays();
    this._buildFraunhoferFilaments();
    this._buildAmbientPhotons();
    this._buildHarmonicArcsGroup();
    this._buildReplayWavefront();
    this._buildOverlayPins();
    this._bindEvents();

    this.resize();
    this.flyToOverview(true);
    this._rebuildHarmonicArcs(this.selectedLogin, true);
    this._loop(performance.now());
  }

  _bandHex(band) {
    return this.theme === "paper" ? band.lightColor : this.darkBandBoost[band.idx] || band.color;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070910);
    this.scene.fog = new THREE.FogExp2(0x070910, 0.0062);

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.2, 340);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);
  }

  /**
   * Subtle James-Turrell-inspired darkroom architectural atmosphere dome:
   * eliminates dead flat #000 void by bathing the optical chamber in deep midnight-indigo
   * spatial depth, an ultra-soft horizon light bloom, and delicate spectral air scattering.
   */
  _buildAtmosphereDome() {
    const domeGeo = new THREE.SphereGeometry(165, 36, 24);
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          // Deep architectural midnight-indigo darkroom gradient (brighter near optical horizon, velvety deep above/below)
          float horizon = exp(-pow(d.y * 2.4, 2.0));
          float zenith  = smoothstep(-0.2, 0.85, d.y);

          // Soft ambient volumetric chromatic mist (warm amber-rose left/upper, cool sapphire-violet right/lower)
          float warmMist = exp(-pow((d.x + 0.35) * 1.4, 2.0)) * exp(-pow((d.y - 0.12) * 2.2, 2.0));
          float coolMist = exp(-pow((d.x - 0.38) * 1.3, 2.0)) * exp(-pow((d.y + 0.05) * 2.1, 2.0));
          float breath = 0.92 + 0.08 * sin(uTime * 0.35);

          vec3 baseDark = mix(vec3(0.028, 0.033, 0.052), vec3(0.052, 0.064, 0.105), horizon);
          baseDark += vec3(0.075, 0.042, 0.055) * warmMist * breath;
          baseDark += vec3(0.032, 0.058, 0.115) * coolMist * breath;
          baseDark = mix(baseDark, vec3(0.018, 0.022, 0.036), zenith * 0.55);

          vec3 basePaper = mix(vec3(0.945, 0.933, 0.902), vec3(0.905, 0.892, 0.858), zenith * 0.45);
          gl_FragColor = vec4(mix(baseDark, basePaper, uPaper), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.domeMesh = new THREE.Mesh(domeGeo, this.domeMat);
    this.scene.add(this.domeMesh);
  }

  _makeStarGlintTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    const cx = 64;
    const cy = 64;

    const rad = g.createRadialGradient(cx, cy, 0, cx, cy, 46);
    rad.addColorStop(0, "rgba(255,255,255,0.95)");
    rad.addColorStop(0.14, "rgba(255,255,255,0.45)");
    rad.addColorStop(0.45, "rgba(215,232,255,0.09)");
    rad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rad;
    g.fillRect(0, 0, 128, 128);

    const drawSpike = (rx, ry) => {
      g.save();
      g.translate(cx, cy);
      g.scale(rx / 64, ry / 64);
      const sg = g.createRadialGradient(0, 0, 0, 0, 0, 64);
      sg.addColorStop(0, "rgba(255,255,255,0.82)");
      sg.addColorStop(0.35, "rgba(255,255,255,0.16)");
      sg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = sg;
      g.beginPath();
      g.arc(0, 0, 64, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawSpike(60, 2.8);
    drawSpike(2.8, 50);

    return new THREE.CanvasTexture(c);
  }

  /**
   * Brushed-obsidian optical studio bench surface catching soft mirrored reflections
   * directly beneath the prism and ALL 8 spectral rays, plus whisper-faint radial
   * spectrometer depth rings (soft-fading, never harsh wireframe lines).
   */
  _buildObsidianFloor() {
    this.floorGroup = new THREE.Group();
    this.floorGroup.position.y = -2.6;

    const floorGeo = new THREE.PlaneGeometry(150, 150);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
        uPrismPos: { value: new THREE.Vector3(-18.5, 0, 0) },
        uRingMode: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        uniform vec3 uPrismPos;
        uniform float uRingMode;
        varying vec3 vWorldPos;

        vec3 rainbow(float t) {
          vec3 c1 = vec3(1.0, 0.35, 0.35);
          vec3 c2 = vec3(1.0, 0.62, 0.20);
          vec3 c3 = vec3(0.20, 0.83, 0.60);
          vec3 c4 = vec3(0.35, 0.64, 0.98);
          vec3 c5 = vec3(0.84, 0.58, 1.0);
          if (t < 0.25) return mix(c1, c2, t * 4.0);
          if (t < 0.5)  return mix(c2, c3, (t - 0.25) * 4.0);
          if (t < 0.75) return mix(c3, c4, (t - 0.5) * 4.0);
          return mix(c4, c5, (t - 0.75) * 4.0);
        }

        void main() {
          vec2 dPrism = vWorldPos.xz - uPrismPos.xz;
          float distPrism = length(dPrism);

          // 1. Soft illuminated bench stage glow beneath the entire optical instrument
          float stageDist = length(vWorldPos.xz - vec2(uRingMode > 0.5 ? 0.0 : -1.0, 0.0));
          float stageAura = exp(-stageDist * stageDist * 0.00075) * 0.22;

          // 2. Soft mirrored caustic reflection beneath crystal prism & incoming white beam
          float prismPool = exp(-distPrism * distPrism * 0.014) * 0.24;
          float beamRefl = (uRingMode < 0.5)
            ? exp(-pow(dPrism.y * 0.42, 2.0)) * smoothstep(0.0, -5.0, dPrism.x) * (1.0 - smoothstep(-28.0, -40.0, dPrism.x)) * 0.14
            : 0.0;

          // 3. Soft mirrored 8-band spectral reflections cast onto the dark obsidian table!
          float fanMask = 0.0;
          vec3 fanCol = vec3(0.5);
          if (uRingMode < 0.5) {
            float angle = atan(dPrism.y, max(0.001, dPrism.x));
            float inFan = smoothstep(0.64, 0.42, abs(angle)) * smoothstep(1.5, 9.0, dPrism.x) * (1.0 - smoothstep(22.0, 40.0, distPrism));
            // Subtle 8-ray periodic reflection modulation so you see soft mirrored streaks of the 8 beams
            float rayPhase = ((angle / 0.96) + 0.5) * 7.0;
            float rayStreak = 0.55 + 0.45 * pow(0.5 + 0.5 * cos((rayPhase - floor(rayPhase + 0.5)) * 6.28318), 2.0);
            float tSpec = clamp((angle + 0.52) / 1.04, 0.0, 1.0);
            fanCol = rainbow(tSpec);
            fanMask = inFan * rayStreak * 0.2;
          } else {
            float ringBand = exp(-pow((distPrism - 14.0) * 0.09, 2.0));
            float ang = atan(dPrism.y, dPrism.x);
            float armStreak = 0.55 + 0.45 * pow(0.5 + 0.5 * cos(ang * 8.0), 2.0);
            float tSpec = fract((ang + 3.1415926) / 6.2831853);
            fanCol = rainbow(tSpec);
            fanMask = ringBand * armStreak * 0.2;
          }

          // 4. Ultra-delicate recessed radial spectrometer depth bands (soft-feathered, NOT crisp white lines)
          float radialRipples = (0.5 + 0.5 * cos(stageDist * 0.42)) * exp(-stageDist * stageDist * 0.0012) * 0.045;

          vec3 darkColor = vec3(0.14, 0.19, 0.30) * (stageAura + radialRipples)
                         + vec3(0.82, 0.90, 1.0) * (prismPool + beamRefl)
                         + fanCol * fanMask;
          vec3 paperColor = mix(vec3(0.88, 0.86, 0.81), fanCol * 0.9, fanMask * 2.2);

          float darkAlpha = clamp(stageAura + prismPool + beamRefl + fanMask + radialRipples, 0.0, 0.52);
          float paperAlpha = clamp((prismPool + fanMask) * 0.48, 0.0, 0.16);
          gl_FragColor = vec4(mix(darkColor, paperColor, uPaper), mix(darkAlpha, paperAlpha, uPaper));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorShaderMat);
    this.floorGroup.add(this.floorMesh);
    this.scene.add(this.floorGroup);
  }

  _buildPrismAndBeam() {
    this.prismGroup = new THREE.Group();
    this.prismPos = new THREE.Vector3(-18.5, 0.2, 0);
    this.prismTargetPos = this.prismPos.clone();
    this.prismGroup.position.copy(this.prismPos);

    // Tall optical flint-glass triangular prism with chromatic Fresnel edge dispersion
    const prismRadius = 2.9;
    const prismHeight = 7.2;
    const prismGeo = new THREE.CylinderGeometry(prismRadius, prismRadius, prismHeight, 3, 1);
    prismGeo.rotateY(Math.PI / 6);

    this.prismShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(vViewDir);
          float ndv = abs(dot(N, V));

          // Flint-glass chromatic Fresnel dispersion along grazing angles
          float fR = pow(1.0 - ndv, 2.3);
          float fG = pow(1.0 - ndv, 2.65);
          float fB = pow(1.0 - ndv, 3.05);
          vec3 chromaFresnel = vec3(fR * 0.96, fG * 0.98, fB * 1.06);

          // Dual soft studio specular reflections across glass facets
          vec3 L1 = normalize(vec3(-0.55, 0.76, 0.35));
          vec3 L2 = normalize(vec3(0.65, 0.35, -0.55));
          float spec1 = pow(max(0.0, abs(dot(N, normalize(L1 + V)))), 42.0) * 0.55;
          float spec2 = pow(max(0.0, abs(dot(N, normalize(L2 + V)))), 28.0) * 0.24;

          // Subtle internal chromatic caustic belt centered at optical beam plane
          float bandGlow = exp(-pow(vLocalPos.y * 0.55, 2.0));
          float hueShift = smoothstep(-2.4, 2.4, vLocalPos.z);
          vec3 dispTint = mix(vec3(1.0, 0.42, 0.34), vec3(0.42, 0.65, 1.0), hueShift);

          // Smooth vertical body fade near top/bottom so crystal feels sculptural & soft
          float vertSoft = 1.0 - 0.22 * smoothstep(2.6, 3.6, abs(vLocalPos.y));

          vec3 darkCol = mix(chromaFresnel * vec3(0.84, 0.91, 1.0), dispTint, 0.28 * bandGlow)
                       + vec3(1.0, 0.99, 0.96) * (spec1 + spec2);
          vec3 paperCol = mix(vec3(0.95, 0.97, 1.0), vec3(0.24, 0.28, 0.36), fG * 0.55);

          vec3 col = mix(darkCol, paperCol, uPaper);
          float alpha = mix(
            (0.038 + fG * 0.44 + (spec1 + spec2) * 0.52 + bandGlow * 0.07) * vertSoft,
            (0.13 + fG * 0.34 + spec1 * 0.25) * vertSoft,
            uPaper
          );
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.prismMesh = new THREE.Mesh(prismGeo, this.prismShaderMat);
    this.prismGroup.add(this.prismMesh);

    // Multi-layer 3D volumetric internal rainbow dispersion (3 feathered layers so it never looks like a flat slice)
    const internalGeo = new THREE.PlaneGeometry(3.4, 2.7);
    internalGeo.rotateX(-Math.PI / 2);
    this.internalDispMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        varying vec2 vUv;
        vec3 spectrumColor(float t) {
          vec3 c1 = vec3(0.94, 0.32, 0.32);
          vec3 c2 = vec3(0.96, 0.68, 0.16);
          vec3 c3 = vec3(0.13, 0.77, 0.45);
          vec3 c4 = vec3(0.23, 0.55, 0.96);
          vec3 c5 = vec3(0.75, 0.52, 0.98);
          if (t < 0.25) return mix(c1, c2, t * 4.0);
          if (t < 0.5)  return mix(c2, c3, (t - 0.25) * 4.0);
          if (t < 0.75) return mix(c3, c4, (t - 0.5) * 4.0);
          return mix(c4, c5, (t - 0.75) * 4.0);
        }
        void main() {
          float halfWidth = mix(0.04, 0.48, pow(vUv.x, 0.85));
          float dy = abs(vUv.y - 0.5);
          float mask = exp(-pow(dy / max(0.015, halfWidth), 2.4) * 2.2);
          float tSpec = clamp((vUv.y - (0.5 - halfWidth)) / max(0.01, halfWidth * 2.0), 0.0, 1.0);
          vec3 spec = spectrumColor(tSpec);
          vec3 col = mix(vec3(1.0), spec, smoothstep(0.04, 0.82, vUv.x));
          float shimmer = 0.9 + 0.1 * sin(vUv.x * 14.0 - uTime * 2.6);
          float edgeFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
          float alpha = mask * shimmer * edgeFade * mix(0.24, 0.13, uPaper);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    [-0.22, 0, 0.22].forEach((yOff) => {
      const m = new THREE.Mesh(internalGeo, this.internalDispMat);
      m.position.set(0.05, yOff, 0);
      this.prismGroup.add(m);
    });

    // Crisp optical star-glint at prism entry point
    this.glintTex = this._makeStarGlintTexture();
    this.entryFlareMat = new THREE.SpriteMaterial({
      map: this.glintTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.entryFlare = new THREE.Sprite(this.entryFlareMat);
    this.entryFlare.position.set(-1.46, 0, 0);
    this.entryFlare.scale.set(2.1, 2.1, 1);
    this.prismGroup.add(this.entryFlare);

    this.scene.add(this.prismGroup);

    // Continuous GLSL Volumetric Incoming White Laser Beam
    this.beamGroup = new THREE.Group();
    const beamLen = 36;
    const beamPlaneGeo = new THREE.PlaneGeometry(beamLen, 1.55);

    this.beamShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        varying vec2 vUv;
        void main() {
          float r = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-r * r * 72.0);
          float mid  = exp(-r * r * 12.0) * 0.36;
          float halo = exp(-r * r * 3.2) * 0.12;

          float wave = 0.91 + 0.09 * sin(vUv.x * 22.0 - uTime * 3.8);
          float longitudinal = smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.985, 1.0, vUv.x));

          float intensity = (core + mid + halo) * wave * longitudinal;
          vec3 darkCol = mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.996, 0.985), clamp(core * 1.4, 0.0, 1.0));
          vec3 paperCol = vec3(0.11, 0.13, 0.17);
          vec3 col = mix(darkCol, paperCol, uPaper);
          float alpha = mix(clamp(intensity, 0.0, 0.96), clamp((core * 0.85 + mid * 0.32) * longitudinal, 0.0, 0.82), uPaper);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const beamH = new THREE.Mesh(beamPlaneGeo, this.beamShaderMat);
    beamH.position.set(-beamLen / 2 - 1.45, 0, 0);
    const beamV = new THREE.Mesh(beamPlaneGeo, this.beamShaderMat);
    beamV.rotation.x = Math.PI / 2;
    beamV.position.set(-beamLen / 2 - 1.45, 0, 0);
    this.beamGroup.add(beamH, beamV);
    this.prismGroup.add(this.beamGroup);

    // Selection 3D smooth radial Airy-disc diffraction pulse (replaces flat solid RingGeometry)
    const pulseGeo = new THREE.PlaneGeometry(2.2, 2.2);
    pulseGeo.rotateX(-Math.PI / 2);
    this.pulseShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffffff) },
        uAge: { value: 1.0 },
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uAge;
        uniform float uPaper;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r > 1.0 || uAge >= 0.995) discard;
          float wavePos = mix(0.12, 0.92, uAge);
          float ring1 = exp(-pow((r - wavePos) * 14.0, 2.0));
          float ring2 = exp(-pow((r - wavePos * 0.68) * 18.0, 2.0)) * 0.4;
          float fade = pow(1.0 - uAge, 1.4);
          vec3 col = mix(uColor, vec3(1.0), ring1 * 0.45 * (1.0 - uPaper));
          gl_FragColor = vec4(col, (ring1 + ring2) * fade * 0.85);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pulseRing = new THREE.Mesh(pulseGeo, this.pulseShaderMat);
    this.scene.add(this.pulseRing);
  }

  _bandPose(bandIdx, formation) {
    const n = this.atlas.bands.length;
    const t = bandIdx / (n - 1) - 0.5;

    if (formation === "ring") {
      const angle = (bandIdx / n) * Math.PI * 2 - Math.PI / 2;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const origin = dir.clone().multiplyScalar(1.85);
      origin.y = -0.15;
      const totalLen = 22.5;
      return {
        origin,
        end: origin.clone().addScaledVector(dir, totalLen),
        dir,
        totalLen,
        spireStartFrac: 0.2,
        spireEndFrac: 0.92,
        yaw: -angle,
      };
    }

    // PRISM FAN: 8 widely separated straight diverging rays sized so ALL 8 rays + ALL 8 module labels
    // sit cleanly inside the unobstructed left 68% viewport next to the Specimen Card!
    const fanAngle = t * 0.96;
    const dir = new THREE.Vector3(Math.cos(fanAngle), 0, Math.sin(fanAngle));
    const origin = new THREE.Vector3(-17.0, -t * 0.5, t * 2.2);
    const totalLen = 32.0;
    return {
      origin,
      end: origin.clone().addScaledVector(dir, totalLen),
      dir,
      totalLen,
      spireStartFrac: 0.2,
      spireEndFrac: 0.93,
      yaw: -fanAngle,
    };
  }

  /**
   * 8 True-3D Dual-Plane Volumetric Spectral Laser Rays with live `uReveal` sweep.
   */
  _buildSpectralRays() {
    this.bandVisuals = [];
    const n = this.atlas.bands.length;

    const rayVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const rayFrag = `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPaper;
      uniform float uPhase;
      uniform float uReveal;
      uniform float uVertAtten;
      varying vec2 vUv;
      void main() {
        float halfW = mix(0.14, 0.48, smoothstep(0.0, 0.26, vUv.x));
        float distFromCenter = abs(vUv.y - 0.5) / halfW;
        if (distFromCenter > 1.0) discard;

        // Silky Gaussian volumetric optical core (zero geometric edge lines)
        float body = exp(-distFromCenter * distFromCenter * 3.6) * 0.52;
        float spine = exp(-distFromCenter * distFromCenter * 26.0) * 0.65;

        float wave = 0.92 + 0.08 * sin(vUv.x * 16.0 - uTime * 2.1 + uPhase);
        float entryFade = smoothstep(0.0, 0.04, vUv.x);
        float tailFade = 1.0 - smoothstep(0.84, 1.0, vUv.x);

        // Smooth physical wavefront reveal during DISPERSE replay
        float revealMask = 1.0 - smoothstep(uReveal - 0.015, uReveal + 0.015, vUv.x);
        // Subtle hot glow right behind the advancing wavefront tip
        float tipBoost = exp(-pow((vUv.x - uReveal) * 48.0, 2.0)) * step(uReveal, 0.995) * 0.85;

        float alpha = (body + spine + tipBoost * body) * wave * entryFade * tailFade * revealMask * uOpacity * uVertAtten;
        vec3 col = mix(uColor, mix(vec3(1.0), uColor, 0.32), clamp((spine + tipBoost) * (1.0 - uPaper), 0.0, 0.92));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `;

    const horizGeo = new THREE.PlaneGeometry(1, 1.5);
    horizGeo.rotateX(-Math.PI / 2);
    const vertGeo = new THREE.PlaneGeometry(1, 0.52);

    for (let i = 0; i < n; i++) {
      const band = this.atlas.bands[i];
      const pose = this._bandPose(i, this.formation);
      const col = new THREE.Color(this._bandHex(band));

      const group = new THREE.Group();
      const makeMat = (vertAtten) =>
        new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: col.clone() },
            uTime: this.uniformTime,
            uOpacity: { value: 0.76 },
            uPaper: this.uniformPaper,
            uPhase: { value: i * 0.85 },
            uReveal: { value: 1.05 },
            uVertAtten: { value: vertAtten },
          },
          vertexShader: rayVert,
          fragmentShader: rayFrag,
          transparent: true,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });

      const matH = makeMat(1.0);
      const matV = makeMat(0.38);
      group.add(new THREE.Mesh(horizGeo, matH));
      group.add(new THREE.Mesh(vertGeo, matV));
      this.scene.add(group);

      this.bandVisuals.push({
        idx: i,
        band,
        group,
        mats: [matH, matV],
        currOrigin: pose.origin.clone(),
        currEnd: pose.end.clone(),
        currYaw: pose.yaw,
        currLen: pose.totalLen,
        currOpacity: 1,
      });
    }
  }

  /**
   * 280 Real 3D Optical Glass / Edge-Lit Crystal Monolith Pillars.
   * Uses real 3D surface normals, Fresnel glass rim reflections, directional studio specular,
   * and bottom-up edge-lit light-guide luminescence (zero flat sticker look, zero wispy needles).
   */
  _buildFraunhoferFilaments() {
    const { people, meta, bands } = this.atlas;
    const totalDays = Math.max(1, meta.totalDays);

    const bandBuckets = bands.map(() => []);
    people.forEach((p) => bandBuckets[p.primaryBand].push(p.login));

    // Sleek 3D solid crystal monolith geometry with real 3D facets & normals
    const pillarGeo = new THREE.BoxGeometry(0.095, 1.0, 0.52);
    pillarGeo.translate(0, 0.5, 0);

    // Slightly wider invisible raycast hitbox for effortless clicking
    const hitGeo = new THREE.BoxGeometry(0.32, 1.0, 0.78);
    hitGeo.translate(0, 0.5, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const pillarVert = `
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vNormalL;
      varying vec3 vViewDir;
      void main() {
        vH = position.y;
        vNormalL = normal;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `;
    const pillarFrag = `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uBoost;
      uniform float uPaper;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vNormalL;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndv = abs(dot(N, V));

        // Real 3D optical glass Fresnel rim & polished studio specular highlight
        float fresnel = pow(1.0 - ndv, 2.2);
        vec3 L1 = normalize(vec3(-0.55, 0.78, 0.35));
        vec3 L2 = normalize(vec3(0.62, 0.42, -0.58));
        float spec = pow(max(0.0, abs(dot(N, normalize(L1 + V)))), 38.0) * 0.62
                   + pow(max(0.0, abs(dot(N, normalize(L2 + V)))), 24.0) * 0.24;

        // Subtle polished top-facet catchlight (organic glass bevel, not a flat opaque block)
        float isTop = smoothstep(0.65, 0.95, vNormalL.y);
        // Subtle 3D side-edge differentiation so monolith thickness reads crisply
        float isSideEdge = smoothstep(0.65, 0.95, abs(vNormalL.x));

        // Edge-lit glass light-guide gradient: radiant root drinking light from the spectral ray below
        float rootGlow = exp(-vH * 3.8);
        float bodyTransmission = mix(0.88, 0.38, pow(vH, 0.78));

        // Rich crystal tint + white-hot specular & root caustics (in Paper mode, crisp jewel ink tint)
        vec3 deepGlass = mix(uColor * 0.72, uColor, bodyTransmission);
        vec3 highlightTint = mix(vec3(1.0, 0.99, 0.96), vec3(0.12, 0.14, 0.18), uPaper);
        float lightEnergy = clamp(rootGlow * 0.58 + fresnel * 0.48 + spec + isTop * 0.32 + isSideEdge * 0.16 + uBoost * 0.55, 0.0, 1.0);

        vec3 darkCol = mix(deepGlass, highlightTint, lightEnergy * 0.68) + uColor * (rootGlow * 0.45 + uBoost * 0.35);
        vec3 paperCol = mix(uColor * 0.92, vec3(1.0), spec * 0.45 + isTop * 0.22) * (0.85 + 0.15 * bodyTransmission);
        vec3 col = mix(darkCol, paperCol, uPaper);

        float baseAlpha = mix(
          0.26 + bodyTransmission * 0.36 + fresnel * 0.34 + rootGlow * 0.28 + isTop * 0.22 + spec * 0.3 + uBoost * 0.25,
          0.42 + bodyTransmission * 0.32 + fresnel * 0.22 + isTop * 0.15,
          uPaper
        );
        gl_FragColor = vec4(col, clamp(baseAlpha * uOpacity, 0.0, 0.95));
      }
    `;

    this.spires = [];
    this.hitMeshes = [];

    people.forEach((p) => {
      const band = bands[p.primaryBand];
      const baseCol = new THREE.Color(this._bandHex(band));
      const hash = ((p.joinOrder * 2654435761) >>> 0) / 4294967295;

      const tTimeline = Math.min(0.985, Math.max(0.015, p.firstDay / totalDays + (hash - 0.5) * 0.008));
      const bucket = bandBuckets[p.primaryBand];
      const posInBucket = bucket.indexOf(p.login);
      const tIntensity = (posInBucket + 0.5) / Math.max(1, bucket.length);
      const tRing = tIntensity;

      const strength = Math.pow(p.score / 100, 1.45);
      const fullHeight = 0.42 + strength * 3.15;

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: baseCol.clone() },
          uOpacity: { value: 0.78 + strength * 0.22 },
          uBoost: { value: 0.0 },
          uPaper: this.uniformPaper,
        },
        vertexShader: pillarVert,
        fragmentShader: pillarFrag,
        transparent: true,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(pillarGeo, mat);
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData = { login: p.login };
      mesh.add(hitMesh);

      const pose = this._bandPose(p.primaryBand, this.formation);
      const worldPos = this._pointOnRay(pose, tTimeline);
      mesh.position.copy(worldPos);
      mesh.rotation.y = pose.yaw;
      mesh.scale.set(1, fullHeight, 1);

      this.scene.add(mesh);
      this.hitMeshes.push(hitMesh);

      this.spires.push({
        person: p,
        mesh,
        hitMesh,
        mat,
        baseCol,
        tTimeline,
        tIntensity,
        tRing,
        fullHeight,
        currHeight: fullHeight,
        strength,
        currPos: worldPos.clone(),
        targetPos: worldPos.clone(),
        currYaw: pose.yaw,
        targetYaw: pose.yaw,
      });
    });
  }

  _pointOnRay(pose, tUnit) {
    const frac = pose.spireStartFrac + tUnit * (pose.spireEndFrac - pose.spireStartFrac);
    return pose.origin.clone().addScaledVector(pose.dir, frac * pose.totalLen);
  }

  _buildAmbientPhotons() {
    // Layer 1: Delicate sparkling micro-photons drifting through the optical chamber
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Mix of crisp micro-motes near the bench and ultra-soft deep bokeh orbs in the distance
      const isBokeh = i < 28;
      positions[i * 3] = (Math.random() - 0.42) * (isBokeh ? 105 : 82);
      positions[i * 3 + 1] = (Math.random() - 0.35) * (isBokeh ? 42 : 24);
      positions[i * 3 + 2] = (Math.random() - 0.5) * (isBokeh ? 85 : 64);
      const b = this.atlas.bands[i % this.atlas.bands.length];
      const c = new THREE.Color(this._bandHex(b));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      phases[i] = Math.random() * Math.PI * 2;
      sizes[i] = isBokeh ? 14.0 + Math.random() * 14.0 : 1.0 + Math.random() * 1.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        attribute vec3 color;
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vIsBokeh;
        void main() {
          vColor = color;
          vIsBokeh = step(5.0, aSize);
          vTwinkle = 0.5 + 0.5 * sin(uTime * (vIsBokeh > 0.5 ? 0.55 : 1.45) + aPhase);
          vec3 p = position;
          p.y += sin(uTime * 0.32 + aPhase) * (vIsBokeh > 0.5 ? 0.9 : 0.35);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp((135.0 * aSize) / max(12.0, -mv.z), 1.8, 52.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uPaper;
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vIsBokeh;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          float glow = vIsBokeh > 0.5
            ? pow(1.0 - r * r, 2.2) * 0.085
            : exp(-r * r * 3.8) * 0.42;
          gl_FragColor = vec4(vColor, glow * vTwinkle * mix(1.0, 0.42, uPaper));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  _buildHarmonicArcsGroup() {
    this.selectedArcsGroup = new THREE.Group();
    this.hoveredArcsGroup = new THREE.Group();
    this.scene.add(this.selectedArcsGroup);
    this.scene.add(this.hoveredArcsGroup);

    // Reusable Airy-disc radial ripple plane geometry for harmonic touchdown points
    this.rippleGeo = new THREE.PlaneGeometry(1.15, 1.15);
    this.rippleGeo.rotateX(-Math.PI / 2);
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const ch = group.children[0];
      if (ch.geometry && ch.geometry !== this.rippleGeo) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
      group.remove(ch);
    }
  }

  _rebuildHarmonicArcs(login, isSelected) {
    const group = isSelected ? this.selectedArcsGroup : this.hoveredArcsGroup;
    this._clearGroup(group);
    if (!login) return;

    const spire = this.spires.find((s) => s.person.login === login);
    if (!spire) return;
    if (this.replay.active && spire.person.firstDay > this.replay.day) return;

    const p = spire.person;
    const origin = spire.currPos.clone();
    origin.y += Math.max(0.35, spire.currHeight * 0.82);

    const tUnit =
      this.formation === "ring"
        ? spire.tRing
        : this.formation === "intensity"
        ? spire.tIntensity
        : spire.tTimeline;

    const arcVert = `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;
    const arcFrag = `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uAlpha;
      uniform float uPhase;
      uniform float uPaper;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        // Silky fade at both ends + soft cylindrical glow + traveling optical energy pulse
        float ends = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
        float core = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);
        float pulsePos = fract(uTime * 0.42 + uPhase);
        float pulse = exp(-pow((vUv.x - pulsePos) * 8.5, 2.0));
        vec3 col = mix(uColor, vec3(1.0), pulse * 0.65 * (1.0 - uPaper));
        float a = ends * core * (0.42 + pulse * 0.68) * uAlpha;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
      }
    `;

    const rippleVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    const rippleFrag = `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uAlpha;
      uniform float uPhase;
      uniform float uPaper;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        // Soft Airy-disc optical contact spot + delicate breathing diffraction ring
        float center = exp(-r * r * 18.0) * 0.9;
        float ringR = 0.48 + 0.06 * sin(uTime * 2.4 + uPhase);
        float airyRing = exp(-pow((r - ringR) * 10.0, 2.0)) * 0.62;
        float halo = exp(-r * r * 3.8) * 0.22;
        vec3 col = mix(uColor, vec3(1.0), center * 0.5 * (1.0 - uPaper));
        gl_FragColor = vec4(col, clamp((center + airyRing + halo) * uAlpha, 0.0, 0.92));
      }
    `;

    for (let bi = 0; bi < this.atlas.bands.length; bi++) {
      if (bi === p.primaryBand || p.bandTouches[bi] === 0) continue;
      const bv = this.bandVisuals[bi];
      const pose = this._bandPose(bi, this.formation);
      const frac = pose.spireStartFrac + tUnit * (pose.spireEndFrac - pose.spireStartFrac);
      const dir = bv.currEnd.clone().sub(bv.currOrigin).normalize();
      const targetPt = bv.currOrigin.clone().addScaledVector(dir, frac * bv.currLen);
      targetPt.y += 0.05;

      const dist = origin.distanceTo(targetPt);
      const mid = origin.clone().lerp(targetPt, 0.5);
      mid.y += Math.min(7.8, 1.9 + dist * 0.21);

      const curve = new THREE.QuadraticBezierCurve3(origin, mid, targetPt);
      const bandColor = new THREE.Color(this._bandHex(this.atlas.bands[bi]));
      const tubeGeo = new THREE.TubeGeometry(curve, 36, isSelected ? 0.044 : 0.03, 8, false);
      const tubeMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: bandColor.clone() },
          uTime: this.uniformTime,
          uAlpha: { value: isSelected ? 0.92 : 0.52 },
          uPhase: { value: bi * 0.14 },
          uPaper: this.uniformPaper,
        },
        vertexShader: arcVert,
        fragmentShader: arcFrag,
        transparent: true,
        blending: this.theme === "paper" ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(tubeGeo, tubeMat));

      const ripMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: bandColor.clone() },
          uTime: this.uniformTime,
          uAlpha: { value: isSelected ? 0.95 : 0.6 },
          uPhase: { value: bi * 0.9 },
          uPaper: this.uniformPaper,
        },
        vertexShader: rippleVert,
        fragmentShader: rippleFrag,
        transparent: true,
        side: THREE.DoubleSide,
        blending: this.theme === "paper" ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      const rip = new THREE.Mesh(this.rippleGeo, ripMat);
      rip.position.copy(targetPt);
      rip.position.y += 0.03;
      group.add(rip);
    }
  }

  /**
   * Gossamer GLSL Incandescent Optical Wavefront + 8 Wavelength-Matched Intersection Sparks
   * (Replaces the flat solid RingGeometry cardboard cutout!)
   */
  _buildReplayWavefront() {
    this.wavefrontGroup = new THREE.Group();
    this.wavefrontGroup.visible = false;

    // Wide annular mesh whose fragment shader paints a razor-fine luminous edge + silky trailing wake!
    const arcGeo = new THREE.RingGeometry(0.84, 1.03, 128, 1, -0.56, 1.12);
    arcGeo.rotateX(-Math.PI / 2);

    this.wavefrontMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniformTime,
        uPaper: this.uniformPaper,
      },
      vertexShader: `
        varying vec3 vLocal;
        void main() {
          vLocal = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uPaper;
        varying vec3 vLocal;
        void main() {
          float r = length(vLocal.xz);
          float ang = atan(-vLocal.z, vLocal.x); // -0.56 .. +0.56
          // Smooth angular feather so both ends melt softly into darkness (zero sharp cutout ends!)
          float angMask = smoothstep(0.56, 0.42, abs(ang));

          // Leading razor-fine incandescent optical front at r = 1.0 + silky trailing light wake for r < 1.0
          float frontEdge = exp(-pow((r - 1.0) * 95.0, 2.0));
          float softHalo  = exp(-pow((r - 0.992) * 28.0, 2.0)) * 0.34;
          float wake      = smoothstep(0.84, 0.995, r) * step(r, 1.0) * pow((r - 0.84) / 0.16, 3.2) * 0.22;

          float shimmer = 0.9 + 0.1 * sin(ang * 24.0 + uTime * 5.0);
          float alpha = (frontEdge + softHalo + wake) * angMask * shimmer;
          if (alpha < 0.004) discard;

          vec3 darkCol = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.97, 0.9), clamp(frontEdge * 1.2, 0.0, 1.0));
          vec3 paperCol = vec3(0.16, 0.18, 0.24);
          gl_FragColor = vec4(mix(darkCol, paperCol, uPaper), clamp(alpha * mix(0.82, 0.55, uPaper), 0.0, 0.92));
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wavefrontMesh = new THREE.Mesh(arcGeo, this.wavefrontMat);
    this.wavefrontGroup.add(this.wavefrontMesh);

    // 8 sparkling wavelength-matched optical intersection stars gliding along each ray tip!
    this.wavefrontSparks = this.atlas.bands.map((b) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glintTex,
          color: new THREE.Color(this._bandHex(b)),
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.scale.set(1.5, 1.5, 1);
      this.wavefrontGroup.add(sp);
      return sp;
    });

    this.scene.add(this.wavefrontGroup);
  }

  _buildOverlayPins() {
    this.overlayEl.innerHTML = "";

    this.bandLabelEls = this.atlas.bands.map((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "band-3d-tag";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const next = this.isolatedBand === b.idx ? null : b.idx;
        this.cb.onIsolateBand(next);
      });
      this.overlayEl.appendChild(btn);
      return btn;
    });

    this.memberPinEls = [];
    for (let i = 0; i < 14; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "member-3d-pin hidden";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.dataset.login) this.cb.onSelectPerson(btn.dataset.login);
      });
      this.overlayEl.appendChild(btn);
      this.memberPinEls.push(btn);
    }

    // Selected contributor floating crown callout
    this.selectedPinEl = document.createElement("div");
    this.selectedPinEl.className = "selected-3d-pin";
    this.overlayEl.appendChild(this.selectedPinEl);

    // Clear optical semantic annotations: incoming beam label + radial axis start/end markers
    this.beamCaptionEl = document.createElement("div");
    this.beamCaptionEl.className = "axis-3d-caption";
    this.overlayEl.appendChild(this.beamCaptionEl);

    this.axisStartEl = document.createElement("div");
    this.axisStartEl.className = "axis-3d-tick";
    this.overlayEl.appendChild(this.axisStartEl);

    this.axisEndEl = document.createElement("div");
    this.axisEndEl.className = "axis-3d-tick";
    this.overlayEl.appendChild(this.axisEndEl);

    this._refreshLabelTexts();
  }

  _refreshLabelTexts() {
    const t = window.OMNI_I18N[this.lang];
    this.bandLabelEls.forEach((el, i) => {
      const b = this.atlas.bands[i];
      const name = this.lang === "zh" ? b.zh : b.en;
      const col = this._bandHex(b);
      el.style.borderLeftColor = col;
      el.innerHTML = `<span class="tag-dot" style="background:${col}"></span><span class="tag-name">${name}</span><span class="tag-cnt">${b.primaryCount}</span>`;
      el.classList.toggle("active", this.isolatedBand === i);
      el.classList.toggle("dimmed", this.isolatedBand !== null && this.isolatedBand !== i);
    });

    if (this.beamCaptionEl) {
      this.beamCaptionEl.textContent = t.beamCaption;
    }
    if (this.axisStartEl && this.axisEndEl) {
      if (this.formation === "intensity") {
        this.axisStartEl.textContent = t.axisIntStart;
        this.axisEndEl.textContent = t.axisIntEnd;
      } else if (this.formation === "ring") {
        this.axisStartEl.textContent = "";
        this.axisEndEl.textContent = "";
      } else {
        this.axisStartEl.textContent = t.axisTimeStart;
        this.axisEndEl.textContent = t.axisTimeEnd;
      }
    }
  }

  // ── Public Controls & Camera Choreography ────────────────────────────────

  setTheme(theme) {
    this.theme = theme;
    const isPaper = theme === "paper";
    this.uniformPaper.value = isPaper ? 1.0 : 0.0;

    const bgHex = isPaper ? 0xeeeae0 : 0x070910;
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.scene.fog.density = isPaper ? 0.0048 : 0.0062;

    const blend = isPaper ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.floorShaderMat.blending = blend;
    this.beamShaderMat.blending = blend;
    this.internalDispMat.blending = blend;
    this.entryFlareMat.blending = blend;
    this.entryFlareMat.color.setHex(isPaper ? 0x17191e : 0xffffff);
    this.pulseShaderMat.blending = blend;
    this.wavefrontMat.blending = blend;
    this.dustMat.blending = blend;

    this.bandVisuals.forEach((bv) => {
      const col = new THREE.Color(this._bandHex(bv.band));
      bv.mats.forEach((m) => {
        m.uniforms.uColor.value.copy(col);
        m.blending = blend;
      });
    });

    this.wavefrontSparks.forEach((sp, i) => {
      sp.material.color.set(this._bandHex(this.atlas.bands[i]));
      sp.material.blending = blend;
    });

    this.spires.forEach((s) => {
      const col = new THREE.Color(this._bandHex(this.atlas.bands[s.person.primaryBand]));
      s.baseCol.copy(col);
      s.mat.uniforms.uColor.value.copy(col);
    });

    this._refreshLabelTexts();
    this._rebuildHarmonicArcs(this.selectedLogin, true);
  }

  setLang(lang) {
    this.lang = lang;
    this._refreshLabelTexts();
  }

  setCardOpen(open) {
    this.cardOpen = open;
    if (this.isolatedBand === null) {
      this.flyToOverview(false);
    }
  }

  _isMobile() {
    return this.width <= 900;
  }

  _aspectZoomFactor() {
    const aspect = this.width / Math.max(1, this.height);
    if (aspect >= 1.15) return 1.0;
    // Scale camera radius smoothly for vertical phones so horizontal span fits cleanly inside viewport
    return Math.min(2.1, Math.max(1.0, 1.15 / Math.max(0.44, aspect)));
  }

  setFormation(mode) {
    this.formation = mode;
    this._refreshLabelTexts();
    const zoomK = this._aspectZoomFactor();
    const mobile = this._isMobile();
    if (mode === "ring") {
      this.prismTargetPos.set(0, 0.4, 0);
      this.camTarget = {
        yaw: 0.34,
        pitch: mobile ? 1.04 : 0.94,
        radius: Math.min(118, 64 * zoomK * (mobile ? 0.88 : 1.0)),
        tx: !mobile && this.cardOpen ? 6.5 : 0,
        ty: 0.0,
        tz: mobile ? 0 : 0.8,
      };
    } else {
      this.prismTargetPos.set(-18.5, 0.2, 0);
      if (this.isolatedBand === null) {
        this.flyToOverview(false);
      } else {
        this.flyToBand(this.isolatedBand);
      }
    }
    this.autoSway = true;
    this._rebuildHarmonicArcs(this.selectedLogin, true);
  }

  setIsolatedBand(bandIdx) {
    this.isolatedBand = bandIdx;
    this._refreshLabelTexts();
    if (bandIdx === null) {
      this.flyToOverview(false);
    } else {
      this.flyToBand(bandIdx);
    }
  }

  setSelected(login, flyCamera = true) {
    this.selectedLogin = login;
    const spire = this.spires.find((s) => s.person.login === login);
    if (!spire) return;

    this.pulseRing.position.copy(spire.currPos);
    this.pulseRing.position.y += 0.05;
    this.pulseShaderMat.uniforms.uColor.value.copy(spire.baseCol);
    this.pulseAge = 0;

    this._rebuildHarmonicArcs(login, true);
    if (flyCamera && !this.replay.active) {
      this.flyToSpire(spire);
    }
  }

  flyToOverview(instant = false) {
    const zoomK = this._aspectZoomFactor();
    const mobile = this._isMobile();
    if (this.formation === "ring") {
      this.camTarget = {
        yaw: 0.34,
        pitch: mobile ? 1.04 : 0.94,
        radius: Math.min(118, 64 * zoomK * (mobile ? 0.88 : 1.0)),
        tx: !mobile && this.cardOpen ? 6.5 : 0,
        ty: 0.0,
        tz: mobile ? 0 : 0.8,
      };
    } else {
      const shiftX = mobile ? -4.8 : this.cardOpen ? 6.2 : -0.8;
      this.camTarget = {
        yaw: mobile ? -0.1 : -0.22,
        pitch: mobile ? 0.72 : 0.54,
        radius: Math.min(138, 61 * zoomK),
        tx: shiftX,
        ty: 0.0,
        tz: 0.2,
      };
    }
    this.autoSway = true;
    if (instant) Object.assign(this.camState, this.camTarget);
  }

  flyToBand(bandIdx) {
    const pose = this._bandPose(bandIdx, this.formation);
    const mid = this._pointOnRay(pose, 0.5);
    const mobile = this._isMobile();
    const zoomK = mobile ? Math.min(1.55, this._aspectZoomFactor() * 0.78) : 1.0;
    if (this.formation === "ring") {
      const angle = (bandIdx / this.atlas.bands.length) * Math.PI * 2 - Math.PI / 2;
      this.camTarget = {
        yaw: -angle + Math.PI / 2 + 0.32,
        pitch: 0.48,
        radius: 28 * zoomK,
        tx: mid.x + (!mobile && this.cardOpen ? 3.2 : 0),
        ty: mid.y + 0.6,
        tz: mid.z,
      };
    } else {
      const sideSign = bandIdx < 4 ? -1 : 1;
      this.camTarget = {
        yaw: -0.58 + sideSign * 0.18,
        pitch: 0.38,
        radius: 29 * zoomK,
        tx: mid.x + (!mobile && this.cardOpen ? 3.6 : 0),
        ty: mid.y + 0.8,
        tz: mid.z,
      };
    }
    this.autoSway = false;
  }

  flyToSpire(spire) {
    const pose = this._bandPose(spire.person.primaryBand, this.formation);
    const mobile = this._isMobile();
    const tUnit =
      this.formation === "ring"
        ? spire.tRing
        : this.formation === "intensity"
        ? spire.tIntensity
        : spire.tTimeline;
    const pos = this._pointOnRay(pose, tUnit);

    this.camTarget = {
      yaw: this.formation === "ring" ? pose.yaw + 0.5 : -0.44 + (spire.person.primaryBand - 3.5) * 0.06,
      pitch: 0.38,
      radius: mobile ? 34 : 24,
      tx: pos.x + (!mobile && this.cardOpen ? 3.2 : 0),
      ty: pos.y + Math.min(1.8, spire.fullHeight * 0.45),
      tz: pos.z,
    };
    this.autoSway = false;
  }

  // ── Chronological 3D Replay ──────────────────────────────────────────────

  startReplay() {
    this.formation = "timeline";
    this.prismTargetPos.set(-18.5, 0.2, 0);
    this.isolatedBand = null;
    this._refreshLabelTexts();
    this.replay.active = true;
    this.replay.playing = true;
    this.replay.day = 0;
    this.replay.lastTs = performance.now();
    const mobile = this._isMobile();
    const zoomK = this._aspectZoomFactor();
    this.camTarget = {
      yaw: mobile ? -0.2 : -0.36,
      pitch: mobile ? 0.66 : 0.5,
      radius: Math.min(124, 60 * zoomK),
      tx: mobile ? -1.5 : this.cardOpen ? 4.5 : -0.4,
      ty: 0.1,
      tz: 0,
    };
    this.autoSway = false;
    this.cb.onReplayUpdate(this.replay);
  }

  toggleReplayPlay() {
    if (!this.replay.active) return;
    if (this.replay.day >= this.atlas.meta.totalDays) this.replay.day = 0;
    this.replay.playing = !this.replay.playing;
    this.replay.lastTs = performance.now();
    this.cb.onReplayUpdate(this.replay);
  }

  scrubReplay(day) {
    this.replay.active = true;
    this.replay.playing = false;
    this.replay.day = Math.max(0, Math.min(this.atlas.meta.totalDays, day));
    this.cb.onReplayUpdate(this.replay);
  }

  stopReplay() {
    this.replay.active = false;
    this.replay.playing = false;
    this.replay.day = this.atlas.meta.totalDays;
    this.wavefrontGroup.visible = false;
    this._rebuildHarmonicArcs(this.selectedLogin, true);
    this.flyToOverview(false);
    this.cb.onReplayUpdate(this.replay);
  }

  // ── Input & Picking ──────────────────────────────────────────────────────

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _bindEvents() {
    window.addEventListener("resize", () => this.resize());
    const dom = this.renderer.domElement;

    dom.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture(e.pointerId);
      this.autoSway = false;

      if (this.activePointers.size === 1) {
        this.userDragging = true;
        this.dragMoved = false;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        dom.style.cursor = "grabbing";
      } else if (this.activePointers.size === 2) {
        this.dragMoved = true;
        const pts = [...this.activePointers.values()];
        this.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    dom.addEventListener("pointermove", (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointerPx = { x: e.clientX - rect.left, y: e.clientY - rect.top, inside: true };
      this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger pinch-to-zoom on mobile touchscreens
      if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const nextDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.pinchDist > 0) {
          const delta = this.pinchDist - nextDist;
          this.camTarget.radius = Math.max(16, Math.min(132, this.camTarget.radius + delta * 0.16));
        }
        this.pinchDist = nextDist;
        this._hideTooltip();
        return;
      }

      if (this.userDragging && this.activePointers.size === 1) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.lastPointer = { x: e.clientX, y: e.clientY };

        const rotSpeed = this._isMobile() ? 0.008 : 0.0065;
        this.camTarget.yaw -= dx * rotSpeed;
        this.camTarget.pitch = Math.max(0.12, Math.min(1.42, this.camTarget.pitch + dy * 0.006));
        this._hideTooltip();
        return;
      }

      if (e.pointerType === "mouse") {
        this._pickHoveredSpire();
      }
    });

    const endPointer = (e) => {
      const wasSingle = this.activePointers.size === 1;
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchDist = 0;

      if (this.activePointers.size === 0) {
        const shouldPick = this.userDragging && wasSingle && !this.dragMoved;
        this.userDragging = false;
        dom.style.cursor = this.hoveredLogin ? "pointer" : "grab";
        if (shouldPick) {
          const rect = dom.getBoundingClientRect();
          this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          this._pickHoveredSpire();
          if (this.hoveredLogin) {
            this.cb.onSelectPerson(this.hoveredLogin);
          }
        }
      } else if (this.activePointers.size === 1) {
        const remaining = [...this.activePointers.values()][0];
        this.lastPointer = { x: remaining.x, y: remaining.y };
      }
    };
    dom.addEventListener("pointerup", endPointer);
    dom.addEventListener("pointercancel", endPointer);

    dom.addEventListener("pointerleave", () => {
      this.pointerPx.inside = false;
      this.hoveredLogin = null;
      this._clearGroup(this.hoveredArcsGroup);
      this._hideTooltip();
    });

    dom.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.autoSway = false;
        this.camTarget.radius = Math.max(14, Math.min(132, this.camTarget.radius + e.deltaY * 0.03));
      },
      { passive: false }
    );
  }

  _pickHoveredSpire() {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    let hitLogin = null;
    for (const h of hits) {
      if (!h.object.parent.visible) continue;
      hitLogin = h.object.userData.login;
      break;
    }

    if (hitLogin !== this.hoveredLogin) {
      this.hoveredLogin = hitLogin;
      this.renderer.domElement.style.cursor = hitLogin ? "pointer" : "grab";
      if (hitLogin && hitLogin !== this.selectedLogin) {
        this._rebuildHarmonicArcs(hitLogin, false);
      } else {
        this._clearGroup(this.hoveredArcsGroup);
      }
    }

    if (hitLogin) {
      const spire = this.spires.find((s) => s.person.login === hitLogin);
      if (spire) this._showTooltip(spire.person);
    } else {
      this._hideTooltip();
    }
  }

  _showTooltip(p) {
    const band = this.atlas.bands[p.primaryBand];
    const col = this._bandHex(band);
    const bName = this.lang === "zh" ? band.zh : band.en;
    const t = window.OMNI_I18N[this.lang];
    let subText = `${band.nm}nm ${bName} · ${p.commits} ${t.contributionsUnit}`;
    if (this.isolatedBand !== null && p.bandCommits[this.isolatedBand] > 0) {
      const isoBand = this.atlas.bands[this.isolatedBand];
      const isoName = this.lang === "zh" ? isoBand.zh : isoBand.en;
      subText = `${isoName}: ${p.bandCommits[this.isolatedBand]} / ${p.commits} ${t.contributionsUnit}`;
    }

    this.tooltipEl.innerHTML = `
      <div class="tt-top">
        <span class="tt-login">[${p.symbol}] @${p.login}</span>
        <span class="tt-tier">${t.classPrefix} ${p.tier} · ${p.score.toFixed(1)}</span>
      </div>
      <div class="tt-sub">
        <span class="tt-dot" style="background:${col}"></span>
        <span>${subText}</span>
      </div>
    `;
    this.tooltipEl.classList.remove("hidden");
    const tipW = this.tooltipEl.offsetWidth || 220;
    const tipH = this.tooltipEl.offsetHeight || 50;
    const left = Math.min(this.width - tipW - 14, this.pointerPx.x + 16);
    const top = Math.max(66, Math.min(this.height - tipH - 14, this.pointerPx.y - tipH * 0.5));
    this.tooltipEl.style.left = `${left}px`;
    this.tooltipEl.style.top = `${top}px`;
  }

  _hideTooltip() {
    this.tooltipEl.classList.add("hidden");
  }

  // ── Main 60fps Animation Loop ────────────────────────────────────────────

  _loop(ts) {
    const timeSec = ts * 0.001;
    this.uniformTime.value = timeSec;

    if (this.replay.active && this.replay.playing) {
      const dt = Math.min(0.1, (ts - this.replay.lastTs) / 1000);
      this.replay.lastTs = ts;
      this.replay.day += (dt * this.atlas.meta.totalDays) / this.replay.durationSec;
      this.camTarget.yaw += dt * 0.055;
      if (this.replay.day >= this.atlas.meta.totalDays) {
        this.replay.day = this.atlas.meta.totalDays;
        this.replay.playing = false;
      }
      this.cb.onReplayUpdate(this.replay);
    }

    const damp = 0.075;
    this.camState.yaw += (this.camTarget.yaw - this.camState.yaw) * damp;
    this.camState.pitch += (this.camTarget.pitch - this.camState.pitch) * damp;
    this.camState.radius += (this.camTarget.radius - this.camState.radius) * damp;
    this.camState.tx += (this.camTarget.tx - this.camState.tx) * damp;
    this.camState.ty += (this.camTarget.ty - this.camState.ty) * damp;
    this.camState.tz += (this.camTarget.tz - this.camState.tz) * damp;

    const swayYaw = this.autoSway ? Math.sin(timeSec * 0.22) * 0.042 : 0;
    const swayPitch = this.autoSway ? Math.cos(timeSec * 0.17) * 0.016 : 0;
    const effYaw = this.camState.yaw + swayYaw;
    const effPitch = this.camState.pitch + swayPitch;

    const rHoriz = this.camState.radius * Math.cos(effPitch);
    this.camera.position.set(
      this.camState.tx + Math.sin(effYaw) * rHoriz,
      this.camState.ty + Math.sin(effPitch) * this.camState.radius,
      this.camState.tz + Math.cos(effYaw) * rHoriz
    );
    this.camera.lookAt(this.camState.tx, this.camState.ty, this.camState.tz);

    // Prism levitation & floor reflection sync
    this.prismPos.lerp(this.prismTargetPos, 0.08);
    this.prismGroup.position.set(
      this.prismPos.x,
      this.prismPos.y + Math.sin(timeSec * 1.05) * 0.1,
      this.prismPos.z
    );
    this.floorShaderMat.uniforms.uPrismPos.value.copy(this.prismPos);
    const targetRingMode = this.formation === "ring" ? 1.0 : 0.0;
    this.floorShaderMat.uniforms.uRingMode.value += (targetRingMode - this.floorShaderMat.uniforms.uRingMode.value) * 0.08;

    const targetBeamRotZ = this.formation === "ring" ? -Math.PI / 2 : 0;
    this.beamGroup.rotation.z += (targetBeamRotZ - this.beamGroup.rotation.z) * 0.08;
    const glintScale = 2.05 + Math.sin(timeSec * 2.6) * 0.16;
    this.entryFlare.scale.set(glintScale, glintScale, 1);

    // Update 8 dual-plane volumetric spectral rays + real-time wavefront reveal
    const dayInt = Math.min(this.atlas.meta.totalDays, Math.floor(this.replay.day));
    const snap = this.atlas.timeline[dayInt];
    const finalSnap = this.atlas.timeline[this.atlas.timeline.length - 1];
    const replayFrac = this.replay.day / Math.max(1, this.atlas.meta.totalDays);
    const revealU = this.replay.active ? 0.2 + replayFrac * 0.73 : 1.05;
    let movingHarmonics = false;

    this.bandVisuals.forEach((bv, i) => {
      const targetPose = this._bandPose(i, this.formation);
      if (bv.currOrigin.distanceTo(targetPose.origin) > 0.04) movingHarmonics = true;

      bv.currOrigin.lerp(targetPose.origin, 0.085);
      bv.currEnd.lerp(targetPose.end, 0.085);
      bv.currLen += (targetPose.totalLen - bv.currLen) * 0.085;

      let dyaw = targetPose.yaw - bv.currYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      bv.currYaw += dyaw * 0.085;

      const mid = bv.currOrigin.clone().lerp(bv.currEnd, 0.5);
      bv.group.position.copy(mid);
      bv.group.rotation.y = bv.currYaw;
      bv.group.scale.set(bv.currLen, 1, 1);

      const isolatedDim = this.isolatedBand !== null && this.isolatedBand !== i ? 0.13 : 1.0;
      const energy = this.replay.active
        ? snap[4][i] === 0
          ? 0.14
          : 0.35 + 0.65 * Math.pow(snap[4][i] / Math.max(1, finalSnap[4][i]), 0.5)
        : 1.0;

      bv.currOpacity += (isolatedDim * energy - bv.currOpacity) * 0.12;
      const baseAlpha = (this.theme === "paper" ? 0.62 : 0.78) * bv.currOpacity;
      bv.mats.forEach((m) => {
        m.uniforms.uOpacity.value = baseAlpha;
        m.uniforms.uReveal.value = revealU;
      });
    });

    // Update 280 feathered Fraunhofer optical light filaments
    const cutoffDay = this.replay.active ? this.replay.day : this.atlas.meta.totalDays;
    this.spires.forEach((s) => {
      const p = s.person;
      const visible = p.firstDay <= cutoffDay;
      s.mesh.visible = visible;
      if (!visible) return;

      const bv = this.bandVisuals[p.primaryBand];
      const pose = this._bandPose(p.primaryBand, this.formation);
      const tUnit =
        this.formation === "ring"
          ? s.tRing
          : this.formation === "intensity"
          ? s.tIntensity
          : s.tTimeline;
      const frac = pose.spireStartFrac + tUnit * (pose.spireEndFrac - pose.spireStartFrac);
      const dir = bv.currEnd.clone().sub(bv.currOrigin).normalize();

      s.targetPos.copy(bv.currOrigin).addScaledVector(dir, frac * bv.currLen);
      s.targetYaw = bv.currYaw;

      s.currPos.lerp(s.targetPos, 0.1);
      s.currYaw += (s.targetYaw - s.currYaw) * 0.1;
      s.mesh.position.copy(s.currPos);
      s.mesh.rotation.y = s.currYaw;

      const isSelected = p.login === this.selectedLogin;
      const isHovered = p.login === this.hoveredLogin;
      const isoMatch = this.isolatedBand === null || p.primaryBand === this.isolatedBand || p.bandTouches[this.isolatedBand] > 0;

      const ageDays = cutoffDay - p.firstDay;
      const growFactor = this.replay.active ? Math.min(1, Math.max(0.06, ageDays / 7)) : 1;
      const focusBoost = isSelected ? 1.3 : isHovered ? 1.18 : 1.0;
      const targetH = s.fullHeight * growFactor * focusBoost;
      s.currHeight += (targetH - s.currHeight) * 0.14;

      const thick = isSelected ? 1.85 : isHovered ? 1.45 : 1.0;
      s.mesh.scale.set(thick, s.currHeight, isSelected ? 1.25 : 1.0);

      const flash = this.replay.active && ageDays < 10 ? 1 - ageDays / 10 : 0;
      s.mat.uniforms.uOpacity.value = isoMatch ? (isSelected || isHovered ? 0.98 : 0.64 + s.strength * 0.32) : 0.08;
      s.mat.uniforms.uBoost.value = isSelected ? 0.92 : isHovered ? 0.55 : flash * 1.15;
    });

    if (movingHarmonics || this.replay.active) {
      this._rebuildHarmonicArcs(this.selectedLogin, true);
    }

    // Smooth radial diffraction selection pulse
    if (this.pulseAge < 1) {
      this.pulseAge = Math.min(1, this.pulseAge + 0.02);
      const scale = 1.6 + this.pulseAge * 4.2;
      this.pulseRing.scale.set(scale, 1, scale);
      this.pulseShaderMat.uniforms.uAge.value = this.pulseAge;
    } else {
      this.pulseShaderMat.uniforms.uAge.value = 1.0;
    }

    // Incandescent optical wavefront + 8 wavelength-matched intersection sparks during DISPERSE replay
    if (this.replay.active) {
      this.wavefrontGroup.visible = true;
      const r = 32.0 * revealU;
      this.wavefrontMesh.position.set(-17.0, 0.04, 0);
      this.wavefrontMesh.scale.set(r, 1, r);

      this.wavefrontSparks.forEach((sp, i) => {
        const bv = this.bandVisuals[i];
        const dir = bv.currEnd.clone().sub(bv.currOrigin).normalize();
        const tipPt = bv.currOrigin.clone().addScaledVector(dir, revealU * bv.currLen);
        sp.position.copy(tipPt);
        sp.position.y += 0.08;
        const sc = 1.35 + Math.sin(timeSec * 6.0 + i) * 0.22;
        sp.scale.set(sc, sc, 1);
      });
    }

    this.dustPoints.rotation.y = timeSec * 0.008;
    this.renderer.render(this.scene, this.camera);
    this._updateProjectedOverlays();

    requestAnimationFrame((nextTs) => this._loop(nextTs));
  }

  _projectToScreen(vec3) {
    const v = vec3.clone().project(this.camera);
    if (v.z > 1) return null;
    return {
      x: (v.x * 0.5 + 0.5) * this.width,
      y: (-v.y * 0.5 + 0.5) * this.height,
      z: v.z,
    };
  }

  _updateProjectedOverlays() {
    const mobile = this._isMobile();
    const safeRight = !mobile && this.cardOpen && this.width > 980 ? this.width - 426 : this.width - 12;
    const safeTop = mobile ? 148 : 66;
    const safeBottom = mobile ? this.height - 108 : this.height - 76;
    const placedBoxes = [];
    const overlaps = (x0, y0, x1, y1) =>
      placedBoxes.some((b) => !(x1 < b[0] || x0 > b[2] || y1 < b[1] || y0 > b[3]));

    const selSpire = this.spires.find((s) => s.person.login === this.selectedLogin);
    if (selSpire && selSpire.mesh.visible) {
      const crown = selSpire.currPos.clone();
      crown.y += selSpire.currHeight + 0.58;
      const pt = this._projectToScreen(crown);
      const halfW = (this.selectedPinEl.offsetWidth || 120) * 0.5;
      if (pt && pt.x - halfW > 8 && pt.x + halfW < safeRight && pt.y > safeTop && pt.y < safeBottom) {
        this.selectedPinEl.textContent = `[${selSpire.person.symbol}] @${selSpire.person.login}`;
        this.selectedPinEl.style.opacity = "1";
        this.selectedPinEl.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -100%)`;
        placedBoxes.push([pt.x - halfW - 6, pt.y - 28, pt.x + halfW + 6, pt.y + 4]);
      } else {
        this.selectedPinEl.style.opacity = "0";
      }
    } else {
      this.selectedPinEl.style.opacity = "0";
    }

    // 2. Project ALL 8 module band labels cleanly (with anti-overlap guard on compact mobile screens)
    this.bandVisuals.forEach((bv, i) => {
      const el = this.bandLabelEls[i];
      const dir = bv.currEnd.clone().sub(bv.currOrigin).normalize();
      const anchor = bv.currEnd.clone().addScaledVector(dir, this.formation === "ring" ? 1.5 : 0.6);
      anchor.y += 0.15;
      const pt = this._projectToScreen(anchor);
      const tagW = el.offsetWidth || 140;
      const isFan = this.formation !== "ring";

      const hiddenByIsolation = this.isolatedBand !== null && this.isolatedBand !== i;
      if (!pt || hiddenByIsolation || pt.y < safeTop || pt.y > safeBottom) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
        return;
      }

      let xDraw = pt.x;
      let txTransform = "translate(-50%, -50%)";
      let bx0, bx1;
      if (isFan) {
        xDraw = Math.max(8, Math.min(pt.x + 4, safeRight - tagW - 6));
        txTransform = "translate(0%, -50%)";
        bx0 = xDraw;
        bx1 = xDraw + tagW;
      } else {
        xDraw = Math.max(tagW * 0.5 + 8, Math.min(safeRight - tagW * 0.5 - 6, pt.x));
        bx0 = xDraw - tagW * 0.5;
        bx1 = xDraw + tagW * 0.5;
      }

      if (mobile && overlaps(bx0 - 2, pt.y - 11, bx1 + 2, pt.y + 11)) {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
      } else {
        el.style.opacity = "0.96";
        el.style.pointerEvents = "auto";
        el.style.transform = `translate3d(${xDraw}px, ${pt.y}px, 0) ${txTransform}`;
        if (mobile) placedBoxes.push([bx0 - 2, pt.y - 11, bx1 + 2, pt.y + 11]);
      }
    });

    // 3. Project incoming beam caption & radial axis start/end captions (FAN mode)
    if (this.formation !== "ring" && this.isolatedBand === null) {
      const beamPt = this._projectToScreen(new THREE.Vector3(this.prismPos.x - 5.5, this.prismPos.y + 1.15, 0));
      const capHalfW = (this.beamCaptionEl.offsetWidth || 150) * 0.5;
      if (beamPt && !mobile && beamPt.x < safeRight - 100 && beamPt.y > safeTop && beamPt.y < safeBottom) {
        const cx = Math.max(capHalfW + 18, beamPt.x);
        this.beamCaptionEl.style.opacity = "0.9";
        this.beamCaptionEl.style.transform = `translate3d(${cx}px, ${beamPt.y}px, 0) translate(-50%, -50%)`;
      } else {
        this.beamCaptionEl.style.opacity = "0";
      }

      const botBv = this.bandVisuals[this.bandVisuals.length - 1];
      const botDir = botBv.currEnd.clone().sub(botBv.currOrigin).normalize();
      const perpOut = new THREE.Vector3(-botDir.z, 0, botDir.x);
      const tickOffset = mobile ? 3.8 : 2.0;
      const startPt3 = botBv.currOrigin.clone().addScaledVector(botDir, botBv.currLen * 0.2).addScaledVector(perpOut, tickOffset);
      const endPt3 = botBv.currOrigin.clone().addScaledVector(botDir, botBv.currLen * 0.93).addScaledVector(perpOut, tickOffset);
      const sPt = this._projectToScreen(startPt3);
      const ePt = this._projectToScreen(endPt3);

      const sX = sPt ? Math.max(66, sPt.x) : 0;
      const eX = ePt ? Math.min(safeRight - 58, ePt.x) : 0;
      const sHits = sPt && mobile && overlaps(sX - 58, sPt.y - 12, sX + 58, sPt.y + 12);
      const eHits = ePt && mobile && overlaps(eX - 52, ePt.y - 12, eX + 52, ePt.y + 12);

      if (sPt && !sHits && sPt.x > 16 && sPt.x < safeRight - 60 && sPt.y > safeTop && sPt.y < safeBottom) {
        this.axisStartEl.style.opacity = "0.85";
        this.axisStartEl.style.transform = `translate3d(${sX}px, ${sPt.y}px, 0) translate(-50%, -50%)`;
      } else {
        this.axisStartEl.style.opacity = "0";
      }

      if (ePt && !eHits && ePt.x > 60 && ePt.x < safeRight - 20 && ePt.y > safeTop && ePt.y < safeBottom) {
        this.axisEndEl.style.opacity = "0.85";
        this.axisEndEl.style.transform = `translate3d(${eX}px, ${ePt.y}px, 0) translate(-50%, -50%)`;
      } else {
        this.axisEndEl.style.opacity = "0";
      }
    } else {
      this.beamCaptionEl.style.opacity = "0";
      this.axisStartEl.style.opacity = "0";
      this.axisEndEl.style.opacity = "0";
    }

    const showMembers = this.isolatedBand !== null && !this.replay.active;
    if (!showMembers) {
      this.memberPinEls.forEach((el) => el.classList.add("hidden"));
      return;
    }

    const bIdx = this.isolatedBand;
    const topMembers = this.spires
      .filter((s) => s.person.bandTouches[bIdx] > 0 && s.person.login !== this.selectedLogin)
      .sort(
        (a, b) =>
          b.person.bandCommits[bIdx] - a.person.bandCommits[bIdx] ||
          b.person.bandTouches[bIdx] - a.person.bandTouches[bIdx] ||
          b.person.score - a.person.score
      )
      .slice(0, this.memberPinEls.length);

    this.memberPinEls.forEach((el, idx) => {
      const s = topMembers[idx];
      if (!s || !s.mesh.visible) {
        el.classList.add("hidden");
        return;
      }
      const crown = s.currPos.clone();
      crown.y += s.currHeight + 0.5;
      const pt = this._projectToScreen(crown);
      const bCommits = s.person.bandCommits[bIdx];
      const label = bCommits > 0 ? `@${s.person.login} · ${bCommits}c` : `@${s.person.login}`;
      const halfW = Math.max(46, label.length * 3.5 + 10);
      if (
        !pt ||
        pt.x - halfW < 16 ||
        pt.x + halfW > safeRight ||
        pt.y < safeTop + 10 ||
        pt.y > safeBottom - 16 ||
        overlaps(pt.x - halfW - 4, pt.y - 24, pt.x + halfW + 4, pt.y + 4)
      ) {
        el.classList.add("hidden");
        return;
      }
      el.classList.remove("hidden");
      el.classList.toggle("cross-band", s.person.primaryBand !== bIdx);
      el.dataset.login = s.person.login;
      el.textContent = label;
      el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0) translate(-50%, -100%)`;
      placedBoxes.push([pt.x - halfW - 4, pt.y - 24, pt.x + halfW + 4, pt.y + 4]);
    });
  }
};
