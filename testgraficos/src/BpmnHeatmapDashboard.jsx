import React, { useState, useEffect, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Cell, ResponsiveContainer } from 'recharts';
import { Activity, AlertCircle, TrendingUp, Clock, Play, Pause, RotateCcw } from 'lucide-react';

// Configuração da API
const API_CONFIG = {
  baseUrl: 'https://localhost:32769',
  apiKey: 'SuaApiKeyValida2'
};

// Função para buscar dados do heatmap
const fetchHeatmapData = async (tenantId, processDefinitionKey) => {
  const url = `${API_CONFIG.baseUrl}/api/statistics/${tenantId}/bpmn/${processDefinitionKey}/heatmap`;
  
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'accept': 'application/json',
      'x-api-key': API_CONFIG.apiKey
    }
  });
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  return await response.json();
};

// Função para buscar o XML do BPMN
const fetchBpmnXml = async (tenantId, processDefinitionKey) => {
  const url = `${API_CONFIG.baseUrl}/api/statistics/${tenantId}/bpmn/${processDefinitionKey}/xml`;
  
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'accept': 'application/json',
      'x-api-key': API_CONFIG.apiKey
    }
  });
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  
  const data = await response.json();
  return data.bpmn20Xml || data.xml;
};

// Componente principal
export default function BpmnHeatmapDashboard() {
  const [tenantId, setTenantId] = useState('netrin');
  const [processKey, setProcessKey] = useState('onboardingEPS');
  const [heatmapData, setHeatmapData] = useState([]);
  const [bpmnXml, setBpmnXml] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState('heatScore');
  const [isSimulating, setIsSimulating] = useState(false);
  
  const canvasRef = useRef(null);
  const viewerRef = useRef(null);

  // Função para carregar dados
  const loadHeatmap = async () => {
    if (!tenantId || !processKey) {
      setError('Preencha Tenant ID e Process Key');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [data, xml] = await Promise.all([
        fetchHeatmapData(tenantId, processKey),
        fetchBpmnXml(tenantId, processKey)
      ]);
      
      setHeatmapData(data);
      setBpmnXml(xml);
    } catch (err) {
      setError(`Erro ao carregar dados: ${err.message}`);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Carregar dados automaticamente ao montar
  useEffect(() => {
    loadHeatmap();
  }, []);

  // Renderizar BPMN quando XML estiver disponível
  useEffect(() => {
    if (!bpmnXml || !canvasRef.current) return;

    const renderBpmn = async () => {
      try {
        // Importar dinamicamente para evitar SSR issues
        const BpmnViewer = (await import('bpmn-js/lib/Viewer')).default;
        
        const viewer = new BpmnViewer({
          container: canvasRef.current,
          width: '100%',
          height: '600px'
        });

        viewerRef.current = viewer;

        await viewer.importXML(bpmnXml);
        
        const canvas = viewer.get('canvas');
        canvas.zoom('fit-viewport');

        // Aplicar heatmap
        if (heatmapData.length > 0) {
          applyHeatmap(viewer, heatmapData);
        }

      } catch (err) {
        console.error('Erro ao renderizar BPMN:', err);
        setError('Erro ao renderizar diagrama BPMN');
      }
    };

    renderBpmn();

    return () => {
      if (viewerRef.current) {
        viewerRef.current.destroy();
      }
    };
  }, [bpmnXml, heatmapData]);

  // Função para aplicar heatmap
  const applyHeatmap = (viewer, data) => {
    const overlays = viewer.get('overlays');
    const elementRegistry = viewer.get('elementRegistry');

    data.forEach(item => {
      const element = elementRegistry.get(item.activityId);
      if (!element) return;

      const color = getHeatColor(item.heatScore);
      
      overlays.add(item.activityId, {
        position: {
          top: -5,
          left: -5
        },
        html: `
          <div style="
            background: ${color};
            opacity: 0.4;
            width: ${element.width + 10}px;
            height: ${element.height + 10}px;
            border-radius: 4px;
            pointer-events: none;
            border: 2px solid ${color};
          "></div>
        `
      });

      // Adicionar badge com informações
      overlays.add(item.activityId, {
        position: {
          top: -25,
          right: -10
        },
        html: `
          <div style="
            background: ${color};
            color: white;
            padding: 2px 8px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: bold;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            white-space: nowrap;
          ">
            ${item.executions}x | ${(item.avgDurationMs / 1000).toFixed(1)}s
            ${item.incidents > 0 ? ` | ⚠️ ${item.incidents}` : ''}
          </div>
        `
      });
    });
  };

  // Controles de simulação (opcional)
  const toggleSimulation = async () => {
    if (!viewerRef.current) return;

    try {
      const toggleMode = viewerRef.current.get('toggleMode');
      toggleMode.toggleMode();
      setIsSimulating(!isSimulating);
    } catch (err) {
      console.log('Token simulation não disponível');
    }
  };

  const resetSimulation = () => {
    if (!viewerRef.current) return;
    
    const canvas = viewerRef.current.get('canvas');
    canvas.zoom('fit-viewport');
  };

  // Função para obter cor baseada no heatScore
  const getHeatColor = (score) => {
    if (score >= 0.7) return '#ef4444'; // Vermelho
    if (score >= 0.5) return '#f97316'; // Laranja
    if (score >= 0.3) return '#eab308'; // Amarelo
    if (score >= 0.15) return '#84cc16'; // Verde-amarelo
    return '#22c55e'; // Verde
  };

  // Ordenar dados
  const sortedData = [...heatmapData].sort((a, b) => {
    if (sortBy === 'heatScore') return b.heatScore - a.heatScore;
    if (sortBy === 'executions') return b.executions - a.executions;
    if (sortBy === 'avgDurationMs') return b.avgDurationMs - a.avgDurationMs;
    if (sortBy === 'incidents') return b.incidents - a.incidents;
    return 0;
  });

  // Top 10 para o gráfico
  const top10Data = sortedData.slice(0, 10);

  // Estatísticas gerais
  const totalActivities = heatmapData.length;
  const totalExecutions = heatmapData.reduce((sum, item) => sum + item.executions, 0);
  const totalIncidents = heatmapData.reduce((sum, item) => sum + item.incidents, 0);
  const avgDuration = heatmapData.length > 0
    ? (heatmapData.reduce((sum, item) => sum + item.avgDurationMs, 0) / heatmapData.length / 1000).toFixed(2)
    : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Cabeçalho */}
        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-blue-500">
          <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
            <Activity className="text-blue-500" size={32} />
            BPMN Heatmap Dashboard
          </h1>
          <p className="text-gray-600 mt-2">Análise de performance de atividades BPMN</p>
        </div>

        {/* Formulário de busca */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tenant ID
              </label>
              <input
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="netrin"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Process Definition Key
              </label>
              <input
                type="text"
                value={processKey}
                onChange={(e) => setProcessKey(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="onboardingEPS"
              />
            </div>
            <div className="flex items-end">
              <button
                onClick={loadHeatmap}
                disabled={loading}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {loading ? 'Carregando...' : 'Buscar Heatmap'}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="text-red-500 flex-shrink-0" size={20} />
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}
        </div>

        {/* Cards de estatísticas */}
        {heatmapData.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-blue-500">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Total de Atividades</p>
                  <p className="text-2xl font-bold text-gray-800 mt-1">{totalActivities}</p>
                </div>
                <Activity className="text-blue-500" size={32} />
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-green-500">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Total de Execuções</p>
                  <p className="text-2xl font-bold text-gray-800 mt-1">{totalExecutions}</p>
                </div>
                <TrendingUp className="text-green-500" size={32} />
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-yellow-500">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Duração Média</p>
                  <p className="text-2xl font-bold text-gray-800 mt-1">{avgDuration}s</p>
                </div>
                <Clock className="text-yellow-500" size={32} />
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-red-500">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Total de Incidentes</p>
                  <p className="text-2xl font-bold text-gray-800 mt-1">{totalIncidents}</p>
                </div>
                <AlertCircle className="text-red-500" size={32} />
              </div>
            </div>
          </div>
        )}

        {/* NOVO: Canvas BPMN com Heatmap */}
        {bpmnXml && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">Diagrama do Processo (Heatmap)</h2>
              <div className="flex gap-2">
                <button
                  onClick={resetSimulation}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors flex items-center gap-2"
                  title="Resetar visualização"
                >
                  <RotateCcw size={16} />
                  Reset
                </button>
              </div>
            </div>
            <div 
              ref={canvasRef} 
              className="border border-gray-200 rounded-lg"
              style={{ height: '600px', background: '#fafafa' }}
            />
            <div className="mt-4 flex items-center justify-center gap-6 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#22c55e' }}></div>
                <span>Baixo (0-0.15)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#eab308' }}></div>
                <span>Médio (0.3-0.5)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#f97316' }}></div>
                <span>Alto (0.5-0.7)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded" style={{ background: '#ef4444' }}></div>
                <span>Crítico (0.7+)</span>
              </div>
            </div>
          </div>
        )}

        {/* Gráfico de barras */}
        {heatmapData.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-800">Top 10 Atividades por Heat Score</h2>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="heatScore">Heat Score</option>
                <option value="executions">Execuções</option>
                <option value="avgDurationMs">Duração Média</option>
                <option value="incidents">Incidentes</option>
              </select>
            </div>

            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={top10Data} margin={{ top: 5, right: 30, left: 20, bottom: 100 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="activityId" 
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  interval={0}
                />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="heatScore" name="Heat Score">
                  {top10Data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getHeatColor(entry.heatScore)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Tabela de dados */}
        {heatmapData.length > 0 && (
          <div className="bg-white rounded-lg shadow-md overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-800">Detalhes das Atividades</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Activity ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Execuções
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Duração Média (ms)
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Incidentes
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Heat Score
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {sortedData.map((item, index) => (
                    <tr key={index} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {item.activityId}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {item.executions}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {item.avgDurationMs.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {item.incidents}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium"
                          style={{
                            backgroundColor: `${getHeatColor(item.heatScore)}20`,
                            color: getHeatColor(item.heatScore)
                          }}
                        >
                          {item.heatScore.toFixed(4)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}