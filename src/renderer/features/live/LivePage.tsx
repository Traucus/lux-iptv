import React from 'react';
import { SectionPage } from '../catalog/SectionPage';

export function LivePage(): React.ReactElement {
  return <SectionPage type="live" title="En vivo" emptyText="No hay canales en la lista." />;
}

export default LivePage;
