import { Center, useGLTF } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import React, { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import DiamondMesh from './DiamondMesh';
import MetalMesh from './MetalMesh';

// --- DATA CONFIGURATION ---
const heads = {
  coushion: [
    '/finalrings/heads/COUSHION/glb/4PRONGCUSHION.glb',
    '/finalrings/heads/COUSHION/glb/CLASSICBASKETCUSHION.glb',
    '/finalrings/heads/COUSHION/glb/PAVEHALOCUSHION.glb',
    '/finalrings/heads/COUSHION/glb/TUTULIPBASKETCUSHION.glb',
  ],
  ovel: [
    '/finalrings/heads/OVEL/glb/4PRONGOVAL.glb',
    '/finalrings/heads/OVEL/glb/CLASSICBASKETOVAL.glb',
    '/finalrings/heads/OVEL/glb/PAVEHALOOVAL.glb',
    '/finalrings/heads/OVEL/glb/TUTULIPBASKETOVAL.glb',
  ],
  pear: [
    '/finalrings/heads/PEAR/glb/5PRONGPEAR.glb',
    '/finalrings/heads/PEAR/glb/CLASSICBASKETPEAR.glb',
    '/finalrings/heads/PEAR/glb/PAVEHALOPEAR.glb',
  ],
  princess: [
    '/finalrings/heads/PRINCESS/glb/4PRONGPRINCESS.glb',
    '/finalrings/heads/PRINCESS/glb/CLASSICBASKETPRINCESS.glb',
    '/finalrings/heads/PRINCESS/glb/PAVEHALOPRINCESS.glb',
    '/finalrings/heads/PRINCESS/glb/TUTULIPBASKETPRINCESS.glb',
  ],
  round: [
    '/finalrings/heads/ROUND/glb/4PRONGROUND.glb',
    '/finalrings/heads/ROUND/glb/CLASSICBASKETROUND.glb',
    '/finalrings/heads/ROUND/glb/PAVEHALOROUND.glb',
    '/finalrings/heads/ROUND/glb/TUTULIPBASKETROUND.glb',
  ],
};

const shanks = [
  '/finalrings/bottoms/glb/1SideStone.glb',
  '/finalrings/bottoms/glb/2PlainBand.glb',
  '/finalrings/bottoms/glb/3twistshank.glb',
  '/finalrings/bottoms/glb/4diamondshank.glb',
];

// Exact Carat Theory luxury metal tones:
// [0] Rose Gold (brown button), [1] Yellow Gold (green button), [2] White Gold (white button)
const colors = ['#DEB6A6', '#E8CA8C', '#E8E4DC'];

function RingModel({ headPath, shankPath, headColor, shankColor, texture }) {
  const head = useGLTF(headPath);
  const shank = useGLTF(shankPath);

  const renderNodes = (gltf, metalColor, prefix) => {
    if (!gltf || !gltf.nodes) return null;
    return Object.values(gltf.nodes).map((node, i) => {
      if (!node.geometry) return null;

      const nm = (node.name || '').toLowerCase();
      const mnm = (node.material?.name || '').toLowerCase();

      // Filter out non-rendered helper objects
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
        return null;
      }

      const isDiamond =
        nm.includes('diamond') ||
        nm.includes('gem') ||
        mnm.includes('diamond') ||
        mnm.includes('gem');

      if (isDiamond) {
        return (
          <DiamondMesh
            geometry={node.geometry}
            key={`${prefix}-d-${i}-${node.uuid}`}
            texture={texture}
          />
        );
      } else {
        return (
          <MetalMesh
            geometry={node.geometry}
            key={`${prefix}-m-${i}-${node.uuid}`}
            color={metalColor}
          />
        );
      }
    });
  };

  return (
    <Center>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        {renderNodes(head, headColor, 'head')}
      </group>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        {renderNodes(shank, shankColor, 'shank')}
      </group>
    </Center>
  );
}

// --- MAIN COMPONENT ---
export default function NewRings() {
  const [getshape, setShape] = useState('ovel');
  const [gethead, setHead] = useState(2); // Classic basket
  const [getshank, setShank] = useState(1); // Side stone shank

  // Default to Yellow Gold matching Carat Theory URL
  const [getheadcolor, setHeadcolor] = useState(colors[1]);
  const [getshankcolor, setShankcolor] = useState(colors[1]);

  const headPath = heads[getshape]?.[gethead - 1] || heads['ovel'][1];
  const shankPath = shanks[getshank - 1] || shanks[0];

  // DOM Event Listeners preserving current UI bindings
  useEffect(() => {
    const handleShape = (e) => setShape(e.target.value);
    const handleHead = (e) => setHead(Number(e.target.value));
    const handleShank = (e) => setShank(Number(e.target.value));

    const shapeBtns = document.querySelectorAll('.shape>div>button');
    const headBtns = document.querySelectorAll('.head>button');
    const shankBtns = document.querySelectorAll('.shank>button');

    shapeBtns.forEach((b) => b.addEventListener('click', handleShape));
    headBtns.forEach((b) => b.addEventListener('click', handleHead));
    shankBtns.forEach((b) => b.addEventListener('click', handleShank));

    const headColorBtns = document.querySelectorAll('.head-color>button');
    const shankColorBtns = document.querySelectorAll('.shank-color>button');

    headColorBtns.forEach((b, i) => (b.onclick = () => setHeadcolor(colors[i % colors.length])));
    shankColorBtns.forEach((b, i) => (b.onclick = () => setShankcolor(colors[i % colors.length])));

    return () => {
      shapeBtns.forEach((b) => b.removeEventListener('click', handleShape));
      headBtns.forEach((b) => b.removeEventListener('click', handleHead));
      shankBtns.forEach((b) => b.removeEventListener('click', handleShank));
      headColorBtns.forEach((b) => (b.onclick = null));
      shankColorBtns.forEach((b) => (b.onclick = null));
    };
  }, []);

  // Raw HDR equirectangular texture used directly by diamond TIR raytracer
  const rawHdr = useLoader(RGBELoader, '/metal_01.hdr');
  useEffect(() => {
    if (rawHdr) {
      rawHdr.mapping = THREE.EquirectangularReflectionMapping;
    }
  }, [rawHdr]);

  return (
    <group scale={0.16}>
      <Suspense fallback={null}>
        <RingModel
          key={`${getshape}-${gethead}-${getshank}`}
          headPath={headPath}
          shankPath={shankPath}
          headColor={getheadcolor}
          shankColor={getshankcolor}
          texture={rawHdr}
        />
      </Suspense>
    </group>
  );
}

// Preload models
Object.values(heads).forEach((shapeArray) => {
  shapeArray.forEach((path) => useGLTF.preload(path));
});
shanks.forEach((path) => useGLTF.preload(path));