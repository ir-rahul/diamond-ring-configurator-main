import React, { useState } from 'react';
import RingViewer from './RingViewer';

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

// Exact Carat Theory presets:
// [0] Rose Gold (brown), [1] Yellow Gold (green), [2] White Gold (white)
const colors = [0xDEB6A6, 0xE8CA8C, 0xE8E4DC];

export default function App() {
  const [shape, setShape] = useState('ovel');
  const [headIndex, setHeadIndex] = useState(2); // Classic Basket Oval
  const [shankIndex, setShankIndex] = useState(1); // Side Stone Shank
  const [headColor, setHeadColor] = useState(colors[1]); // Yellow Gold
  const [shankColor, setShankColor] = useState(colors[1]); // Yellow Gold

  const shapeHeads = heads[shape] || heads.ovel;
  const headPath = shapeHeads[Math.min(headIndex - 1, shapeHeads.length - 1)] || shapeHeads[0];
  const shankPath = shanks[shankIndex - 1] || shanks[0];

  return (
    <div className="main">
      <div>
        <RingViewer
          headPath={headPath}
          shankPath={shankPath}
          headColor={headColor}
          shankColor={shankColor}
        />
      </div>

      <div>
        <div className="shape">
          <div>
            <button value="coushion" onClick={() => setShape('coushion')}>coushion</button>
            <button value="ovel" onClick={() => setShape('ovel')}>ovel</button>
            <button value="pear" onClick={() => setShape('pear')}>pear</button>
            <button value="princess" onClick={() => setShape('princess')}>princess</button>
            <button value="round" onClick={() => setShape('round')}>round</button>
          </div>
        </div>

        <br />

        <div>
          heads
          <div className="head">
            <button value="1" onClick={() => setHeadIndex(1)}>1</button>
            <button value="2" onClick={() => setHeadIndex(2)}>2</button>
            <button value="3" onClick={() => setHeadIndex(3)}>3</button>
            <button value="4" onClick={() => setHeadIndex(4)}>4</button>
            <button value="5" onClick={() => setHeadIndex(5)}>5</button>
          </div>

          color
          <div className="head-color">
            <button onClick={() => setHeadColor(colors[0])}>brown</button>
            <button onClick={() => setHeadColor(colors[1])}>green</button>
            <button onClick={() => setHeadColor(colors[2])}>white</button>
          </div>
        </div>

        <br />

        <div>
          shanks
          <div className="shank">
            <button value="1" onClick={() => setShankIndex(1)}>1</button>
            <button value="2" onClick={() => setShankIndex(2)}>2</button>
            <button value="3" onClick={() => setShankIndex(3)}>3</button>
            <button value="4" onClick={() => setShankIndex(4)}>4</button>
          </div>

          color
          <div className="shank-color">
            <button onClick={() => setShankColor(colors[0])}>brown</button>
            <button onClick={() => setShankColor(colors[1])}>green</button>
            <button onClick={() => setShankColor(colors[2])}>white</button>
          </div>
        </div>
      </div>
    </div>
  );
}
