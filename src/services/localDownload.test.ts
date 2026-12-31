import { it, expect, vi, afterEach } from 'vitest';
import type { EvaluatedLicense } from '../types/license';
import { createDownloader, prepareFile } from './localDownload';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { manualStone } from './manualPlacement';
import { formSizes } from './forms';

const shape = SHAPE_PRESETS[0];
const stone = manualStone({x:5,y:5},STONE_SIZE_CATALOG[0],'test');
const license = {id:'license'} as EvaluatedLicense;
const file = () => prepareFile('svg',[stone],shape,0,null);
afterEach(()=>{vi.restoreAllMocks(); vi.unstubAllGlobals();});

it.each([1000,5000,5001,10000,20000,20001])('local cut capacity %i', n=>{
  const items=Array.from({length:n},(_,i)=>({...stone,x:i%200*4,y:Math.floor(i/200)*4}));
  for (const format of ['dxf','svg'] as const) {
    const build=()=>prepareFile(format,items,shape,0.4,null);
    if(n>20000) {expect(build).toThrow(/taş sayısı/); continue;}
    const start=performance.now();
    const output=build();
    console.log(format,n,Math.round(performance.now()-start),'ms');
    expect(output.text.match(format==='svg'?/<circle /g:/CIRCLE/g)).toHaveLength(n);
  }
},20000);
it('preserves nonround SVG and checks both diameters against neighbours and edges',()=>{
  const item=manualStone({x:5,y:5},formSizes[0],'square');
  expect(prepareFile('svg',[item],shape,0,null).text).toContain('<polygon');
  const box={...shape,outer:[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}],holes:[],extraComponents:[]};
  for(const key of ['stoneDiameter','holeDiameter']){
    const big={...stone,[key]:4};
    for(const format of ['dxf','svg'] as const){
      expect(()=>prepareFile(format,[big,{...big,x:8}],box,0,0)).toThrow(/aralığı/);
      expect(()=>prepareFile(format,[{...big,x:1}],box,0,0)).toThrow(/sınırı/);
    }
  }
});
it('sends no geometry, ignores concurrent clicks and retries a failed handoff with the same ID',async()=>{
  const fetchMock=vi.fn(async(_url:string,_options:RequestInit)=>Response.json({license}));
  vi.stubGlobal('fetch',fetchMock);
  vi.stubGlobal('URL',{createObjectURL:()=> 'blob:test',revokeObjectURL:vi.fn()});
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementationOnce(()=>{throw Error('click')}).mockImplementation(()=>{});
  const download=createDownloader();
  await expect(download(()=>{throw Error('invalid')},'cloudflare',license)).rejects.toThrow('invalid');
  expect(fetchMock).not.toHaveBeenCalled();
  const run=()=>download(file,'cloudflare',license);
  const first=run();
  await expect(run()).resolves.toBeUndefined();
  await expect(first).rejects.toThrow('click');
  await run();
  expect(click).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls).toHaveLength(2);
  expect(fetchMock.mock.calls[0]).toEqual(['/api/export/authorize',{
    method:'POST',headers:{'Idempotency-Key':expect.any(String),'X-License-Id':license.id},signal:expect.anything(),
  }]);
  expect(fetchMock.mock.calls[0][1]?.headers).toEqual(fetchMock.mock.calls[1][1]?.headers);
});

it('blocks DXF handoff on denial and reuses the request ID after a lost response',async()=>{
  const fetchMock=vi.fn(async(_url:string,_options:RequestInit)=>Response.json({error:'Hak bitti'},{status:403}))
    .mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch',fetchMock);
  vi.stubGlobal('URL',{createObjectURL:()=> 'blob:test',revokeObjectURL:vi.fn()});
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  const download=createDownloader();
  const run=()=>download(()=>prepareFile('dxf',[stone],shape,0,null),'cloudflare',license);
  await expect(run()).rejects.toThrow('offline');
  await expect(run()).rejects.toThrow('Hak bitti');
  expect(click).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(Response.json({license}));
  await run();
  expect(click).toHaveBeenCalledOnce();
  for (const [url,request] of fetchMock.mock.calls) {
    expect(url).toBe('/api/export/authorize');
    expect(request.body).toBeUndefined();
    expect(request.headers).toEqual(fetchMock.mock.calls[0][1].headers);
  }
});

it('retains a lost SVG receipt across an unrelated DXF, then retires it on success', async () => {
  const send = vi.fn(async (_url:string, _options:RequestInit) => Response.json({license}))
    .mockRejectedValueOnce(Error('offline'));
  vi.stubGlobal('fetch',send);
  vi.stubGlobal('URL',{createObjectURL:()=> 'blob:test',revokeObjectURL:vi.fn()});
  vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  const download = createDownloader();
  await expect(download(file,'cloudflare',license)).rejects.toThrow('offline');
  await download(()=>prepareFile('dxf',[stone],shape,0,null),'cloudflare',license);
  await download(file,'cloudflare',license);
  await download(file,'cloudflare',license);
  const ids = send.mock.calls.map(([,options]) => new Headers(options.headers).get('Idempotency-Key'));
  expect(ids[2]).toBe(ids[0]);
  expect(new Set(ids).size).toBe(3);
});
