import { render, screen, fireEvent } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { ProductionPanel } from './ProductionPanel';
import { STONE_SIZE_CATALOG } from '../data/presets';
import { manualStone } from '../services/manualPlacement';

it('uses pairs for consumption and passes an explicit measured grade to the shared export',async()=>{
  const size=STONE_SIZE_CATALOG[0];
  const exportGrade=vi.fn();
  render(<ProductionPanel width={120} stones={[manualStone({x:5,y:5},size,'a')]} sizes={[size]} exportGrade={exportGrade}/>);
  fireEvent.click(screen.getByText('Ayakkabı üretimi ve taş maliyeti'));
  fireEvent.change(await screen.findByLabelText('Sipariş adedi'),{target:{value:'10'}});
  expect(screen.getByText(/Çiftte 2 · Siparişte 20 \+ 1 fire/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Ayakkabı numarası'),{target:{value:'39'}});
  fireEvent.change(screen.getByLabelText('Kalıp eni (mm)'),{target:{value:'130'}});
  fireEvent.click(screen.getByLabelText('Aynalı tek'));
  fireEvent.click(screen.getByText('Tek indir'));
  expect(exportGrade).toHaveBeenCalledWith('dxf',{size:39,widthMm:130,mirror:true});
  localStorage.clear();
});
