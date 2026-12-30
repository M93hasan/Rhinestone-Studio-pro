import {expect,it} from 'vitest';
import {gradeShoe,pairOrder} from './production';
import {prepareFile} from './localDownload';
import {manualStone} from './manualPlacement';
import {STONE_SIZE_CATALOG} from '../data/presets';

const first=manualStone({x:4,y:5},STONE_SIZE_CATALOG[0],'a');
const second=manualStone({x:7,y:5},STONE_SIZE_CATALOG[1],'b');
const shape={id:'shoe',name:'Model',description:'',hasHoles:false,widthMm:20,heightMm:10,
  outer:[{x:0,y:0},{x:20,y:0},{x:20,y:10},{x:0,y:10}],holes:[]};

it('rounds waste per size and charges only actual quantities',()=>{
  const order=pairOrder(STONE_SIZE_CATALOG,[first,second,first],{currency:'TRY',orderQuantity:3,
    wastagePercent:5,unitPrices:{[first.sizeId]:0.1,[second.sizeId]:0.2}});
  expect(order.summary.rows[0]).toMatchObject({stonesPerUnit:4,totalBaseStones:12,totalWithWastage:13});
  expect(order.summary).toMatchObject({totalWithWastage:20,grandTotalCost:2.7});
  expect(order.pairCost).toBeCloseTo(0.9);
  expect(order.complete).toBe(true);
});

it('mirrors the design, grades centres and refuses an unsafe smaller size',()=>{
  const base=[{...first,angle:30},second];
  const job=gradeShoe(shape,base,{size:42,widthMm:30,mirror:true});
  expect(job.shape.outer[0]).toEqual({x:30,y:0});
  expect(job.stones[0]).toMatchObject({x:24,y:7.5,angle:330,stoneDiameter:first.stoneDiameter,holeDiameter:first.holeDiameter});
  expect(base[0].x).toBe(4);
  expect(prepareFile('dxf',job.stones,job.shape,0.4,0).filename).toContain('42-ayna');
  const small=gradeShoe(shape,base,{size:32,widthMm:10,mirror:false});
  expect(()=>prepareFile('svg',small.stones,small.shape,0.4,0)).toThrow(/aralığı/);
});
