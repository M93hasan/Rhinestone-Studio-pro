import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FootwearPanel } from './FootwearPanel';
import { SHAPE_PRESETS, STONE_SIZE_CATALOG } from '../data/presets';
import { calculatePlacement } from '../services/realPlacement';
import type { PlacementSettings } from '../types/studio';

it('stops on the first denied file, guards double clicks and invalidates stale sizes',async()=>{
  const shape=SHAPE_PRESETS.find(s=>s.id==='heart')!;
  const sizes=STONE_SIZE_CATALOG.filter(s=>s.id==='ss16');
  const settings:PlacementSettings={shapeId:shape.id,layoutMode:'grid',selectedSizeIds:['ss16'],
    gap:0.4,edgeGap:0.8,gapBasis:'stone',step:1.5,seed:1};
  const source=calculatePlacement(shape,sizes,settings);
  const send=vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
  render(<FootwearPanel shape={shape} settings={settings} source={source} selectedSizes={sizes}
    pairMirrorActive={false} onTogglePairMirror={()=>{}} onExportBatchItem={send}/>);
  fireEvent.change(screen.getByLabelText('Minimum ayakkabı numarası'),{target:{value:'37'}});
  fireEvent.click(screen.getByText('Serileme Hesapla'));
  const all=screen.getByText(/Toplu DXF İndir/);
  fireEvent.click(all);
  fireEvent.click(all);
  await waitFor(()=>expect(screen.getByText(/İşlem durdu/)).toBeInTheDocument());
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0][0]).toMatchObject({euSize:37,side:'left'});
  expect(send.mock.calls[1][0]).toMatchObject({euSize:37,side:'right'});
  send.mockResolvedValue(true);
  fireEvent.click(screen.getByText(/Kalan DXF/));
  await waitFor(()=>expect(screen.queryByText(/Kalan DXF/)).toBeNull());
  expect(send.mock.calls[2][0]).toMatchObject({euSize:37,side:'right'});
  expect(send.mock.calls.filter(([item])=>item.euSize===37 && item.side==='left')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Maksimum ayakkabı numarası'),{target:{value:'41'}});
  expect(screen.queryByText(/Toplu DXF İndir/)).toBeNull();
});
