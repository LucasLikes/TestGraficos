import React from 'react';
import ReactDOM from 'react-dom/client';
import BpmnHeatmapDashboard from './index';  // aponta para src/index.js
import './index.css';  // seu CSS base, pode ajustar conforme precisar

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BpmnHeatmapDashboard />
  </React.StrictMode>
);
