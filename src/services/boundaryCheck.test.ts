import {describe,expect,it} from 'vitest';
import {checkBoundaries} from './boundaryCheck';
import type {ShapePreset} from '../types/studio';
const shape:ShapePreset={id:'x',name:'x',description:'',hasHoles:true,widthMm:20,heightMm:20,
  outer:[{x:0,y:0},{x:20,y:0},{x:20,y:20},{x:0,y:20}],
  holes:[[{x:8,y:8},{x:12,y:8},{x:12,y:12},{x:8,y:12}]]};
describe('Çift çap sınır kontrolü',()=>{
  it('taş sığarken büyük deliğin dış sınırı aşmasını bulur',()=>{
    expect(checkBoundaries(shape,[{x:2,y:4,stoneDiameter:2,holeDiameter:5}],0.5))
      .toEqual({stoneViolations:0,holeViolations:1});
  });
  it('iç boşluk kenarını ve şekil dışını kontrol eder',()=>{
    const r=checkBoundaries(shape,[{x:6.6,y:10,stoneDiameter:2,holeDiameter:4},
      {x:30,y:30,stoneDiameter:2,holeDiameter:4}],0.2);
    expect(r).toEqual({stoneViolations:1,holeViolations:2});
  });
});
