import { useThree, useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export default function Effects() {
  const { gl, scene, camera, size } = useThree();

  const [composer, bloomPass] = useMemo(() => {
    const comp = new EffectComposer(gl);

    const renderPass = new RenderPass(scene, camera);
    comp.addPass(renderPass);

    // Exact Carat Theory Bloom parameters:
    // strength: 0.1, radius: 0.4, threshold: 2.0
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(size.width, size.height),
      0.1, // strength
      0.4, // radius
      2.0  // threshold
    );
    comp.addPass(bloom);

    const outputPass = new OutputPass();
    comp.addPass(outputPass);

    return [comp, bloom];
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setSize(size.width, size.height);
    if (bloomPass) {
      bloomPass.resolution.set(size.width, size.height);
    }
  }, [composer, bloomPass, size]);

  useFrame(() => {
    composer.render();
  }, 1);

  return null;
}
