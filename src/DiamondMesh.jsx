import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  MeshBVH,
  MeshBVHUniformStruct,
  SAH,
  shaderStructs,
  shaderIntersectFunction,
} from 'three-mesh-bvh';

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
  precision highp isampler2D;
  precision highp usampler2D;

  varying vec3 vWorldPosition;
  varying vec3 vNormal;
  varying mat4 vModelMatrixInverse;

  uniform sampler2D envMap;
  uniform float bounces;
  uniform float ior;
  uniform float fresnel;
  uniform mat4  modelMatrix;
  uniform float aberrationStrength;
  uniform vec3  color;

  ${shaderStructs}
  ${shaderIntersectFunction}
  uniform BVH bvh;

  #include <common>

  float fresnelFunc(vec3 viewDir, vec3 worldNormal) {
    float d = clamp(1.0 + dot(viewDir, worldNormal), 0.0, 1.0);
    return pow(d, 5.0);
  }

  vec3 totalInternalReflection(vec3 ro, vec3 rd, vec3 normal, float iorVal, mat4 modelMatrixInverse) {
    vec3 rayDirection = refract(rd, normal, 1.0 / iorVal);
    if (length(rayDirection) == 0.0) {
      rayDirection = reflect(rd, normal);
    }
    vec3 rayOrigin = vWorldPosition + rayDirection * 0.001;
    rayOrigin = (modelMatrixInverse * vec4(rayOrigin, 1.0)).xyz;
    rayDirection = normalize((modelMatrixInverse * vec4(rayDirection, 0.0)).xyz);

    for (float i = 0.0; i < bounces; i++) {
      uvec4 faceIndices = uvec4(0u);
      vec3  faceNormal  = vec3(0.0, 0.0, 1.0);
      vec3  barycoord   = vec3(0.0);
      float side = 1.0, dist = 0.0;
      bvhIntersectFirstHit(bvh, rayOrigin, rayDirection, faceIndices, faceNormal, barycoord, side, dist);
      if (dist <= 0.0) break;
      vec3 hitPos  = rayOrigin + rayDirection * max(dist - 0.001, 0.0);
      vec3 tempDir = refract(rayDirection, faceNormal, iorVal);
      if (length(tempDir) != 0.0) { 
        rayDirection = tempDir; 
        break; 
      }
      rayDirection = reflect(rayDirection, faceNormal);
      rayOrigin = hitPos + rayDirection * 0.005;
    }
    return normalize((modelMatrix * vec4(rayDirection, 0.0)).xyz);
  }

  vec3 sampleEnv(sampler2D e, vec3 d) {
    vec2 uv = equirectUv(d);
    return texture2D(e, uv).rgb;
  }

  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vWorldPosition - cameraPosition);

    // Full 3-channel ray-traced chromatic dispersion through diamond BVH
    vec3 dirG = totalInternalReflection(cameraPosition, viewDir, normal, max(ior, 1.0), vModelMatrixInverse);
    vec3 dirR = totalInternalReflection(cameraPosition, viewDir, normal, max(ior * (1.0 - aberrationStrength), 1.0), vModelMatrixInverse);
    vec3 dirB = totalInternalReflection(cameraPosition, viewDir, normal, max(ior * (1.0 + aberrationStrength), 1.0), vModelMatrixInverse);

    vec3 finalColor = vec3(
      sampleEnv(envMap, dirR).r,
      sampleEnv(envMap, dirG).g,
      sampleEnv(envMap, dirB).b
    ) * color;

    // Specular Fresnel glint on outer facet edges only
    float nFresnel = fresnelFunc(viewDir, normal) * fresnel;
    gl_FragColor = vec4(mix(finalColor, vec3(1.0), nFresnel * 0.35), 1.0);
  }
`;

function makeFallbackDiamond() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.035,
    transmission: 1.0,
    thickness: 0.55,
    ior: 2.42,
    envMapIntensity: 2.8,
    transparent: true,
    opacity: 0.85,
  });
}

export default function DiamondMesh({ geometry, texture }) {
  const materialRef = useRef();

  const bvhStruct = useMemo(() => {
    if (!geometry) return null;
    try {
      const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      const bvh = new MeshBVHUniformStruct();
      bvh.updateFrom(new MeshBVH(nonIndexed, { lazyGeneration: false, strategy: SAH }));
      return bvh;
    } catch (e) {
      console.warn('BVH generation fallback:', e);
      return null;
    }
  }, [geometry]);

  const material = useMemo(() => {
    if (!bvhStruct || !texture) {
      return makeFallbackDiamond();
    }

    return new THREE.ShaderMaterial({
      uniforms: {
        envMap: { value: texture },
        bounces: { value: 3.0 },
        ior: { value: 2.417 },
        aberrationStrength: { value: 0.02 },
        fresnel: { value: 0.5 },
        bvh: { value: bvhStruct },
        color: { value: new THREE.Color(1, 1, 1) },
        viewMatrixInverse: { value: new THREE.Matrix4() },
      },
      vertexShader: DIAMOND_VERT,
      fragmentShader: DIAMOND_FRAG,
      side: THREE.DoubleSide,
    });
  }, [bvhStruct, texture]);

  useFrame(({ camera }) => {
    if (material && material.isShaderMaterial && material.uniforms) {
      if (material.uniforms.viewMatrixInverse) {
        material.uniforms.viewMatrixInverse.value.copy(camera.matrixWorld);
      }
    }
  });

  return (
    <mesh
      ref={materialRef}
      geometry={geometry}
      material={material}
      castShadow
      receiveShadow
    />
  );
}
