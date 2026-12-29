import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {SHAPE_PRESETS} from '../data/presets';

export function finishSetup(mode='Serbest Karışım') {
  fireEvent.click(screen.getByText('Kayıtlı seçimi kullan'));
  fireEvent.click(screen.getByText('Yerleşim tipine geç'));
  fireEvent.click(screen.getByText(mode));
  fireEvent.click(screen.getByText('Yerleşimi oluştur'));
}

export async function startStudio(name='Klasik Kalp') {
  const shape=SHAPE_PRESETS.find(s=>s.name===name)!;
  const d=[shape.outer,...shape.holes].map(points=>'M'+points.map(p=>p.x+','+p.y).join(' L')+(shape.isOpen?'':' Z')).join(' ');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="90mm" height="90mm" viewBox="0 0 90 90">'+
    `<path fill-rule="evenodd" d="${d}" stroke="black" fill="${shape.isOpen?'none':'black'}"/></svg>`;
  await userEvent.upload(screen.getByLabelText('SVG veya DXF dosyası seç'),new File([svg],name+'.svg',{type:'image/svg+xml'}));
  await screen.findByText('Kullanacağın taşları seç',{}, {timeout:8000});
  finishSetup(shape.isOpen?'Çizgi Takibi':'Serbest Karışım');
}
