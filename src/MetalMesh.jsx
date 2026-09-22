import React, { useMemo } from 'react';
import * as THREE from 'three';

export default function MetalMesh({ geometry, color }) {
  const material = useMemo(() => {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(color),
      metalness: 1.0,
      roughness: 0.07,
      envMapIntensity: 1.8,
    });
  }, [color]);

  return (
    <mesh
      geometry={geometry}
      material={material}
      castShadow
      receiveShadow
    />
  );
}
