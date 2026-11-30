import React from 'react';

/** Versión y commit del build (A01), en la esquina del mapa como la atribución de los visores de mapas. */
export const VersionApp: React.FC = () => (
  <span className="rounded-control bg-superficie/90 px-1.5 text-body-sm tabular-nums text-neutral-600">
    v{__APP_VERSION__} · {__APP_COMMIT__}
  </span>
);
