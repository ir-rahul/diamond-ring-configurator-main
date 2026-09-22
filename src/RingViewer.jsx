import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  MeshBVH,
  MeshBVHUniformStruct,
  SAH,
  shaderStructs,
  shaderIntersectFunction,
} from 'three-mesh-bvh';

// Exact Carat Theory Diamond Shader
const DIAMOND_VERT = /* glsl */ `
  uniform mat4 viewMatrixInverse;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vNormal = normalize((viewMatrixInverse * vec4(normalMatrix * normal, 0.0)).xyz);
    vModelMatrixInverse = inverse(modelMatrix);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const DIAMOND_FRAG = /* glsl */ `
  #define ENVMAP_TYPE_CUBE_UV
  precision highp isampler2D;
  precision highp usampler2D;
  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;
  #ifdef ENVMAP_TYPE_CUBEM
    uniform samplerCube envMap;
  #else
    uniform sampler2D envMap;
  #endif
  uniform float bounces;
  ${shaderStructs}
  ${shaderIntersectFunction}
  uniform BVH bvh;
  uniform float ior;
  uniform bool  correctMips;
  uniform vec2  resolution;
  uniform float fresnel;
  uniform mat4  modelMatrix;
  uniform float aberrationStrength;
  uniform vec3  color;
  uniform mat4  viewMatrixInverse;
  uniform mat4  projectionMatrixInverse;
  #include <common>
  #include <cube_uv_reflection_fragment>

  float fresnelFunc(vec3 viewDir, vec3 worldNormal) {
    return pow(1.0 + dot(viewDir, worldNormal), 10.0);
  }

  vec3 totalInternalReflection(vec3 ro, vec3 rd, vec3 normal, float iorVal, mat4 modelMatrixInverse) {
    vec3 rayOrigin    = ro;
    vec3 rayDirection = refract(rd, normal, 1.0 / iorVal);
    rayOrigin    = vWorldPosition + rayDirection * 0.001;
    rayOrigin    = (modelMatrixInverse * vec4(rayOrigin, 1.0)).xyz;
    rayDirection = normalize((modelMatrixInverse * vec4(rayDirection, 0.0)).xyz);
    for (float i = 0.0; i < bounces; i++) {
      uvec4 faceIndices = uvec4(0u);
      vec3  faceNormal  = vec3(0.0, 0.0, 1.0);
      vec3  barycoord   = vec3(0.0);
      float side = 1.0, dist = 0.0;
      bvhIntersectFirstHit(bvh, rayOrigin, rayDirection, faceIndices, faceNormal, barycoord, side, dist);
      vec3 hitPos  = rayOrigin + rayDirection * max(dist - 0.001, 0.0);
      vec3 tempDir = refract(rayDirection, faceNormal, iorVal);
      if (length(tempDir) != 0.0) { rayDirection = tempDir; break; }
      rayDirection = reflect(rayDirection, faceNormal);
      rayOrigin = hitPos + rayDirection * 0.01;
    }
    return normalize((modelMatrix * vec4(rayDirection, 0.0)).xyz);
  }

  #ifdef ENVMAP_TYPE_CUBEM
    vec4 sampleEnv(samplerCube e, vec3 d, vec3 c) {
      return textureGrad(e, d, dFdx(correctMips?c:d), dFdy(correctMips?c:d));
    }
  #else
    vec4 sampleEnv(sampler2D e, vec3 d, vec3 c) {
      vec2 uv=equirectUv(d), cuv=equirectUv(c);
      return textureGrad(e, uv, dFdx(correctMips?cuv:uv), dFdy(correctMips?cuv:uv));
    }
  #endif

  void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    vec3 camDir = normalize((viewMatrixInverse * vec4((projectionMatrixInverse * vec4(uv*2.0-1.0, 0.0, 1.0)).xyz, 0.0)).xyz);
    vec3 normal  = vNormal;
    vec3 viewDir = normalize(vWorldPosition - cameraPosition);
    #ifdef CHROMATIC_ABERRATIONS
      vec3 dirG = totalInternalReflection(cameraPosition, viewDir, normal, max(ior, 1.0), vModelMatrixInverse);
      #ifdef FAST_CHROMA
        vec3 dirR = normalize(dirG + vec3(aberrationStrength * 0.5));
        vec3 dirB = normalize(dirG - vec3(aberrationStrength * 0.5));
      #else
        vec3 dirR = totalInternalReflection(cameraPosition, viewDir, normal, max(ior*(1.0-aberrationStrength), 1.0), vModelMatrixInverse);
        vec3 dirB = totalInternalReflection(cameraPosition, viewDir, normal, max(ior*(1.0+aberrationStrength), 1.0), vModelMatrixInverse);
      #endif
      vec3 finalColor = vec3(sampleEnv(envMap,dirR,camDir).r, sampleEnv(envMap,dirG,camDir).g, sampleEnv(envMap,dirB,camDir).b) * color;
    #else
      vec3 finalColor = sampleEnv(envMap, totalInternalReflection(cameraPosition, viewDir, normal, max(ior,1.0), vModelMatrixInverse), camDir).rgb * color;
    #endif
    float nFresnel = fresnelFunc(viewDir, normal) * fresnel;
    gl_FragColor = vec4(mix(finalColor, vec3(1.0), nFresnel), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeDiamondMaterial(geometry, envTex, width, height) {
  const bvhStruct = new MeshBVHUniformStruct();
  bvhStruct.updateFrom(new MeshBVH(geometry.toNonIndexed(), { lazyGeneration: false, strategy: SAH }));
  const w = envTex?.image?.width ?? 1024;
  const cSize = Math.floor(w / 4);
  const lodMax = Math.floor(Math.log2(cSize));
  const cubeW = 3 * Math.max(cSize, 16 * 7);
  const cubeH = 4 * cSize;

  return new THREE.ShaderMaterial({
    uniforms: {
      envMap: { value: envTex },
      bounces: { value: 3 },
      ior: { value: 3.0 },
      correctMips: { value: true },
      aberrationStrength: { value: 0.02 },
      fresnel: { value: 0.5 },
      bvh: { value: bvhStruct },
      color: { value: new THREE.Color(1, 1, 1) },
      resolution: { value: new THREE.Vector2(width, height) },
      viewMatrixInverse: { value: new THREE.Matrix4() },
      projectionMatrixInverse: { value: new THREE.Matrix4() },
    },
    defines: {
      CUBEUV_TEXEL_WIDTH: `${1.0 / cubeW}`,
      CUBEUV_TEXEL_HEIGHT: `${1.0 / cubeH}`,
      CUBEUV_MAX_MIP: `${lodMax}.0`,
      CHROMATIC_ABERRATIONS: '',
      FAST_CHROMA: '',
    },
    vertexShader: DIAMOND_VERT,
    fragmentShader: DIAMOND_FRAG,
    side: THREE.DoubleSide,
  });
}

function makeFastDiamond() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.035,
    transmission: 1.0,
    thickness: 0.55,
    ior: 2.42,
    envMapIntensity: 2.8,
    transparent: true,
    opacity: 0.72,
  });
}

const METAL_PRESETS = {
  'yellow-gold': { color: 0xE8CA8C, roughness: 0.07, env: 1.8 },
  'white-gold': { color: 0xE8E4DC, roughness: 0.07, env: 1.8 },
  'rose-gold': { color: 0xDEB6A6, roughness: 0.07, env: 1.8 },
};

function makeMetal(colorVal) {
  let color = 0xE8CA8C;
  if (typeof colorVal === 'number') {
    color = colorVal;
  } else if (typeof colorVal === 'string') {
    color = new THREE.Color(colorVal);
  }
  return new THREE.MeshPhysicalMaterial({
    color: color,
    metalness: 1.0,
    roughness: 0.07,
    envMapIntensity: 1.8,
  });
}

export default function RingViewer({
  headPath,
  shankPath,
  headColor,
  shankColor,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = containerRef.current;
    if (!canvas || !wrap) return;

    const iw = wrap.offsetWidth || 600;
    const ih = wrap.offsetHeight || 600;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setSize(iw, ih, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xF7F2EC);

    const DEFAULT_CAM_POS = new THREE.Vector3(0, -6, 2);
    const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);
    const DEFAULT_CAM_UP = new THREE.Vector3(0, 0, 1);

    const camera = new THREE.PerspectiveCamera(35, iw / ih || 1, 0.01, 100);
    camera.position.copy(DEFAULT_CAM_POS);
    camera.up.copy(DEFAULT_CAM_UP);

    const ambient = new THREE.AmbientLight(0xffffff, 0.14);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 5);
    dirLight.position.set(5, 5, 5);
    scene.add(dirLight);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(iw, ih),
      0.1,
      0.4,
      2.0
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const controls = new TrackballControls(camera, canvas);
    controls.rotateSpeed = 2.8;
    controls.zoomSpeed = 0.8;
    controls.noPan = true;
    controls.staticMoving = false;
    controls.dynamicDampingFactor = 0.12;
    controls.minDistance = 4.6;
    controls.maxDistance = 8.8;
    controls.target.copy(DEFAULT_CAM_TARGET);
    controls.update();

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const ringGroup = new THREE.Group();
    scene.add(ringGroup);

    let rawHdr = null;
    let hdrEnvMap = null;
    const diamondMeshes = [];
    const glbCache = new Map();
    let headObj = null;
    let shankObj = null;
    let isDisposed = false;

    function applyMaterials(object, metalColor) {
      const metalMat = makeMetal(metalColor);
      object.updateWorldMatrix(true, true);

      object.traverse((node) => {
        if (!node.isMesh) return;

        const nm = (node.name || '').toLowerCase();
        const mnm = (node.material?.name || '').toLowerCase();
        if (
          nm.includes('finger') ||
          nm.includes('user layer') ||
          nm.includes('user_layer') ||
          nm.includes('user-layer') ||
          mnm.includes('finger') ||
          mnm.includes('user layer') ||
          mnm.includes('user_layer') ||
          mnm.includes('user-layer')
        ) {
          node.visible = false;
          return;
        }
        node.visible = true;

        const isDiamond =
          nm.includes('diamond') ||
          nm.includes('gem') ||
          mnm.includes('diamond') ||
          mnm.includes('gem');

        if (isDiamond) {
          if (!node.material?.isShaderMaterial && rawHdr) {
            const w = wrap.clientWidth || window.innerWidth;
            const h = wrap.clientHeight || window.innerHeight;
            node.material = makeDiamondMaterial(node.geometry, rawHdr, w, h);
          }
        } else {
          node.material = metalMat;
        }

        node.castShadow = true;
        node.receiveShadow = true;
      });
    }

    function rebuildDiamondList() {
      diamondMeshes.length = 0;
      [headObj, shankObj].forEach((obj) => {
        if (!obj) return;
        obj.traverse((node) => {
          if (!node.isMesh) return;
          const mat = node.material;
          if (mat && mat.isShaderMaterial && mat.uniforms?.viewMatrixInverse) {
            diamondMeshes.push(node);
          }
        });
      });
    }

    const RING_TARGET_SIZE = 2.5;
    function alignRing() {
      if (!headObj && !shankObj) return;
      ringGroup.scale.setScalar(1);
      ringGroup.position.set(0, 0, 0);
      const box = new THREE.Box3().setFromObject(ringGroup);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.length() === 0) return;
      const maxDim = Math.max(size.x, size.y, size.z);
      ringGroup.scale.setScalar(RING_TARGET_SIZE / maxDim);
      const box2 = new THREE.Box3().setFromObject(ringGroup);
      const center = new THREE.Vector3();
      box2.getCenter(center);
      ringGroup.position.sub(center);
      controls.target.set(0, 0, 0);
      controls.update();
    }

    function loadGLB(path) {
      if (!glbCache.has(path)) {
        glbCache.set(path, gltfLoader.loadAsync(path).then((gltf) => gltf.scene));
      }
      return glbCache.get(path).then((s) => s.clone(true));
    }

    function loadHead(path, color) {
      loadGLB(path).then((obj) => {
        if (isDisposed) return;
        if (headObj) {
          ringGroup.remove(headObj);
        }
        headObj = obj;
        applyMaterials(headObj, color);
        ringGroup.add(headObj);
        rebuildDiamondList();
        alignRing();
      });
    }

    function loadShank(path, color) {
      loadGLB(path).then((obj) => {
        if (isDisposed) return;
        if (shankObj) {
          ringGroup.remove(shankObj);
        }
        shankObj = obj;
        applyMaterials(shankObj, color);
        ringGroup.add(shankObj);
        rebuildDiamondList();
        alignRing();
      });
    }

    new RGBELoader().load('/metal_01.hdr', (hdr) => {
      if (isDisposed) return;
      rawHdr = hdr;
      rawHdr.mapping = THREE.EquirectangularReflectionMapping;
      hdrEnvMap = pmrem.fromEquirectangular(hdr).texture;
      scene.environment = hdrEnvMap;
      scene.environmentIntensity = 1.12;

      diamondMeshes.forEach((m) => {
        if (m.material?.uniforms?.envMap) {
          m.material.uniforms.envMap.value = hdr;
        }
      });
      pmrem.dispose();

      loadHead(headPath, headColor);
      loadShank(shankPath, shankColor);
    });

    const resizeObserver = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w > 0 && h > 0) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        composer.setSize(w, h);
        bloomPass.resolution.set(w, h);
        controls.handleResize();
        diamondMeshes.forEach((m) => {
          if (m.material?.uniforms?.resolution) {
            m.material.uniforms.resolution.value.set(w, h);
          }
        });
      }
    });
    resizeObserver.observe(wrap);

    let animId;
    function animate() {
      animId = requestAnimationFrame(animate);
      if (ringGroup) ringGroup.rotation.z += 0.0055;
      controls.update();

      diamondMeshes.forEach((m) => {
        if (m.material?.uniforms) {
          m.material.uniforms.viewMatrixInverse.value.copy(camera.matrixWorld);
          m.material.uniforms.projectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
        }
      });

      composer.render();
    }
    animate();

    viewerRef.current = {
      loadHead,
      loadShank,
      applyHeadColor: (c) => {
        if (headObj) {
          applyMaterials(headObj, c);
          rebuildDiamondList();
        }
      },
      applyShankColor: (c) => {
        if (shankObj) {
          applyMaterials(shankObj, c);
          rebuildDiamondList();
        }
      },
    };

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Update models or colors on prop changes
  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.loadHead(headPath, headColor);
    }
  }, [headPath]);

  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.loadShank(shankPath, shankColor);
    }
  }, [shankPath]);

  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.applyHeadColor(headColor);
    }
  }, [headColor]);

  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.applyShankColor(shankColor);
    }
  }, [shankColor]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        background: 'linear-gradient(145deg, #F7F2EC 0%, #EFE6DD 60%, #E5DDD5 100%)',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          outline: 'none',
          cursor: 'grab',
        }}
      />
    </div>
  );
}
