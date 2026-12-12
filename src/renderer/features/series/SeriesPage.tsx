import React from 'react';
import { SectionPage } from '../catalog/SectionPage';

export function SeriesPage(): React.ReactElement {
  return <SectionPage type="series" title="Series" emptyText="No hay series en la lista." />;
}

export default SeriesPage;
