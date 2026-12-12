import React from 'react';
import { SectionPage } from '../catalog/SectionPage';

export function MoviesPage(): React.ReactElement {
  return <SectionPage type="movie" title="Películas" emptyText="No hay películas en la lista." />;
}

export default MoviesPage;
