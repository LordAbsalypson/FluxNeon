

import React, { useState } from 'react';
import { LaserLayer, VisualizerMode, NEON_COLORS, AudioSourceType, GlobalSettings, FrequencyBand } from '../types';

interface ControlPanelProps {
  layers: LaserLayer[];
  setLayers: React.Dispatch<React.SetStateAction<LaserLayer[]>>;
  globalSettings: GlobalSettings;
  setGlobalSettings: React.Dispatch<React.SetStateAction<GlobalSettings>>;
  onSourceChange: (source: AudioSourceType) => void;
  currentSource: AudioSourceType;
  audioActive: boolean;
  isDemo: boolean;
  toggleAudio: () => void;
  toggleDemo: () => void;
  onClose: () => void;
  onFullscreen: () => void;
}

const ControlPanel: React.FC<ControlPanelProps> = ({
  layers,
  setLayers,
  globalSettings,
  setGlobalSettings,
  onSourceChange,
  currentSource,
  audioActive,
  isDemo,
  toggleAudio,
  toggleDemo,
  onClose,
  onFullscreen
}) => {
  const [activeTab, setActiveTab] = useState<'LAYERS' | 'SETTINGS'>('LAYERS');
  const [expandedLayerId, setExpandedLayerId] = useState<string | null>(layers[0]?.id || null);

  const addLayer = () => {
      const newLayer: LaserLayer = {
          id: Date.now().toString(),
          name: `Layer ${layers.length + 1}`,
          enabled: true,
          mode: VisualizerMode.OSCILLOSCOPE,
          band: FrequencyBand.ALL,
          color: NEON_COLORS.GREEN,
          sensitivity: 1.0,
          speed: 1.0,
          thickness: 2,
          bloom: 10,
          patternParams: { p1: 1, p2: 1 }
      };
      setLayers([...layers, newLayer]);
      setExpandedLayerId(newLayer.id);
  };

  const removeLayer = (id: string) => {
      setLayers(layers.filter(l => l.id !== id));
  };

  const updateLayer = <K extends keyof LaserLayer>(id: string, key: K, value: LaserLayer[K]) => {
      setLayers(layers.map(l => l.id === id ? { ...l, [key]: value } : l));
  };
  
  const updatePatternParam = (id: string, param: 'p1' | 'p2', value: number) => {
      setLayers(layers.map(l => l.id === id ? { ...l, patternParams: { ...l.patternParams, [param]: value } } : l));
  };

  const resetSettings = () => {
      setGlobalSettings({
        masterGain: 1.0,
        decay: 0.15,
        strobeEnabled: false,
        strobeInterval: 4,
        autoSwitchEnabled: false,
        autoSwitchInterval: 20
      });
  };

  return (
    <div className="absolute top-0 right-0 h-full w-96 flex flex-col bg-gray-950/90 backdrop-blur-xl border-l border-gray-800 text-gray-200 shadow-2xl font-sans text-xs z-50 transform transition-transform duration-300">
      
      {/* Header - Brand Identity */}
      <div className="px-6 py-5 border-b border-gray-800 flex justify-between items-center bg-black/20">
        <div>
            <h2 className="text-white font-black tracking-tighter text-lg italic">NEON <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">FLUX</span></h2>
        </div>
        <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors" title="Hide Controls (Press O)">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
        </button>
      </div>

      {/* Main Action Bar - Operational Control */}
      <div className="p-4 space-y-3 border-b border-gray-800 bg-gray-900/20">
        
        <div className="flex gap-2">
            <MainActionButton 
                isActive={audioActive && !isDemo} 
                onClick={toggleAudio} 
                activeColor="green"
                label={audioActive && !isDemo ? "LIVE ACTIVE" : "START AUDIO"}
                subLabel="MIC / SYSTEM"
            />
             <MainActionButton 
                isActive={isDemo} 
                onClick={toggleDemo} 
                activeColor="cyan"
                label="DEMO MODE"
                subLabel="SIMULATION"
            />
        </div>

        {/* Source Selector */}
        <div className="flex bg-gray-900 rounded p-1 gap-1">
             <SourceButton 
                active={currentSource === AudioSourceType.MICROPHONE} 
                onClick={() => onSourceChange(AudioSourceType.MICROPHONE)}
                label="MICROPHONE"
             />
             <SourceButton 
                active={currentSource === AudioSourceType.SYSTEM_AUDIO} 
                onClick={() => onSourceChange(AudioSourceType.SYSTEM_AUDIO)}
                label="SYSTEM AUDIO"
             />
        </div>

        <button 
            onClick={onFullscreen}
            className="w-full flex items-center justify-center gap-2 py-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded font-bold tracking-wide transition-all text-[10px]"
        >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
            </svg>
            ENTER THEATRE MODE [F]
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-800">
          <TabButton active={activeTab === 'LAYERS'} onClick={() => setActiveTab('LAYERS')} label={`LAYERS (${layers.length})`} />
          <TabButton active={activeTab === 'SETTINGS'} onClick={() => setActiveTab('SETTINGS')} label="GLOBAL FX" />
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar bg-black/40">
          
          {activeTab === 'LAYERS' && (
              <div className="p-4 space-y-3 pb-20">
                  {layers.map((layer) => (
                      <div 
                        key={layer.id} 
                        className={`
                            border rounded-lg overflow-hidden transition-all duration-200
                            ${expandedLayerId === layer.id ? 'border-gray-600 bg-gray-800/40' : 'border-gray-800 bg-gray-900/20 hover:border-gray-700'}
                            ${layer.enabled ? 'shadow-lg shadow-black/20' : 'opacity-60'}
                        `}
                      >
                          {/* Layer Header Card */}
                          <div className="flex items-center p-3 gap-3 cursor-pointer select-none" onClick={() => setExpandedLayerId(expandedLayerId === layer.id ? null : layer.id)}>
                              <input 
                                type="checkbox" 
                                checked={layer.enabled}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => updateLayer(layer.id, 'enabled', e.target.checked)}
                                className="accent-white h-4 w-4 rounded bg-gray-700 border-gray-600 focus:ring-0 cursor-pointer"
                              />
                              <div className="w-3 h-3 rounded-full shadow-[0_0_8px_currentColor]" style={{backgroundColor: layer.color, color: layer.color}}></div>
                              
                              <div className="flex-1 min-w-0 flex flex-col justify-center">
                                  <div className="font-bold text-gray-200 text-xs truncate tracking-wide">{layer.name}</div>
                                  <div className="text-[9px] text-gray-500 font-mono mt-0.5">
                                      {layer.mode} <span className="text-gray-600">|</span> {layer.band}
                                  </div>
                              </div>
                              
                              <div className={`text-gray-500 transition-transform duration-200 ${expandedLayerId === layer.id ? 'rotate-180' : ''}`}>
                                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                                  </svg>
                              </div>
                          </div>

                          {/* Expanded Controls */}
                          {expandedLayerId === layer.id && (
                              <div className="p-4 bg-black/20 border-t border-gray-800 space-y-5 animate-fadeIn">
                                  
                                  {/* Primary Config */}
                                  <div className="grid grid-cols-2 gap-3">
                                      <div className="space-y-1">
                                          <Label>VISUAL MODE</Label>
                                          <select 
                                            value={layer.mode}
                                            onChange={(e) => updateLayer(layer.id, 'mode', e.target.value as VisualizerMode)}
                                            className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-200 focus:border-blue-500 outline-none text-[10px]"
                                          >
                                              <optgroup label="Reactive Patterns">
                                                <option value={VisualizerMode.GRID_WAVE}>GRID WAVE</option>
                                                <option value={VisualizerMode.TUNNEL}>WORMHOLE</option>
                                                <option value={VisualizerMode.SWARM}>SWARM PHYSICS</option>
                                                <option value={VisualizerMode.PLEXUS}>PLEXUS NET</option>
                                                <option value={VisualizerMode.MATRIX}>MATRIX RAIN</option>
                                                <option value={VisualizerMode.SPECTRUM}>SPECTRUM BARS</option>
                                                <option value={VisualizerMode.OSCILLOSCOPE}>OSCILLOSCOPE</option>
                                                <option value={VisualizerMode.LISSAJOUS}>LISSAJOUS</option>
                                              </optgroup>
                                              <optgroup label="Procedural Art">
                                                <option value={VisualizerMode.ART_NEBULA}>NEBULA CLOUD</option>
                                                <option value={VisualizerMode.ART_GEO_WORMHOLE}>GEO WORMHOLE</option>
                                                <option value={VisualizerMode.ART_CRYSTAL}>CRYSTAL SHARD</option>
                                                <option value={VisualizerMode.ART_CUBE}>HYPER CUBE</option>
                                                <option value={VisualizerMode.ART_DNA}>DNA HELIX</option>
                                                <option value={VisualizerMode.ART_RETRO_SUN}>SYNTH SUN</option>
                                                <option value={VisualizerMode.ART_SKULL}>NEON SKULL</option>
                                                <option value={VisualizerMode.ART_ATOM}>ATOMIC</option>
                                                <option value={VisualizerMode.ART_AI_FACE}>AI ROBOT</option>
                                              </optgroup>
                                          </select>
                                      </div>
                                      <div className="space-y-1">
                                          <Label>REACTIVITY</Label>
                                          <select 
                                            value={layer.band}
                                            onChange={(e) => updateLayer(layer.id, 'band', e.target.value as FrequencyBand)}
                                            className="w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-200 focus:border-blue-500 outline-none text-[10px]"
                                          >
                                              {Object.values(FrequencyBand).map(b => <option key={b} value={b}>{b}</option>)}
                                          </select>
                                      </div>
                                  </div>

                                  {/* Color Palette */}
                                  <div className="space-y-2">
                                      <Label>NEON COLOR</Label>
                                      <div className="flex flex-wrap gap-2">
                                          {Object.values(NEON_COLORS).map(c => (
                                              <button 
                                                key={c} 
                                                className={`w-5 h-5 rounded-full border-2 transition-all hover:scale-110 ${layer.color === c ? 'border-white scale-110 shadow-[0_0_10px_currentColor]' : 'border-transparent opacity-40 hover:opacity-100'}`}
                                                style={{backgroundColor: c, color: c}}
                                                onClick={() => updateLayer(layer.id, 'color', c)}
                                              />
                                          ))}
                                      </div>
                                  </div>

                                  {/* Fine Tuning */}
                                  <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-2">
                                      <Slider label="SENSITIVITY" value={layer.sensitivity} min={0} max={5} step={0.1} onChange={(v) => updateLayer(layer.id, 'sensitivity', v)} />
                                      <Slider label="ANIMATION SPEED" value={layer.speed} min={0} max={5} step={0.1} onChange={(v) => updateLayer(layer.id, 'speed', v)} />
                                      <Slider label="BEAM THICKNESS" value={layer.thickness} min={1} max={10} step={0.5} onChange={(v) => updateLayer(layer.id, 'thickness', v)} />
                                      <Slider label="GLOW INTENSITY" value={layer.bloom} min={0} max={50} step={1} onChange={(v) => updateLayer(layer.id, 'bloom', v)} />
                                      
                                      <div className="col-span-2 border-t border-gray-800 pt-4 mt-2">
                                         <Label>PATTERN MODIFIERS</Label>
                                         <div className="grid grid-cols-2 gap-6 mt-2">
                                            <Slider label="DENSITY / COUNT" value={layer.patternParams.p1} min={1} max={100} step={1} onChange={(v) => updatePatternParam(layer.id, 'p1', v)} />
                                            <Slider label="SHAPE / CHAOS" value={layer.patternParams.p2} min={0} max={5} step={0.1} onChange={(v) => updatePatternParam(layer.id, 'p2', v)} />
                                         </div>
                                      </div>
                                  </div>

                                  <div className="flex justify-end pt-2">
                                      <button onClick={() => removeLayer(layer.id)} className="text-red-400 hover:text-red-300 text-[10px] uppercase font-bold tracking-wider hover:underline transition-all">
                                          Delete Layer
                                      </button>
                                  </div>
                              </div>
                          )}
                      </div>
                  ))}
                  
                  <button onClick={addLayer} className="w-full py-4 bg-gray-900 hover:bg-gray-800 text-gray-400 hover:text-white rounded-lg border-2 border-dashed border-gray-800 hover:border-gray-600 transition-all text-xs font-bold uppercase tracking-widest">
                      + Add New Layer
                  </button>
              </div>
          )}

          {activeTab === 'SETTINGS' && (
              <div className="p-6 space-y-8">
                  
                   {/* Auto Pilot */}
                  <div className="bg-gradient-to-br from-indigo-900/20 to-purple-900/20 border border-indigo-500/30 p-5 rounded-lg space-y-4">
                       <div className="flex justify-between items-start">
                           <div>
                                <h3 className="text-indigo-300 font-bold text-sm tracking-wide">AUTO PILOT</h3>
                                <p className="text-indigo-400/60 text-[10px] mt-1">Automatically rotates patterns while keeping your layer setup intact.</p>
                           </div>
                           <Switch checked={globalSettings.autoSwitchEnabled} onChange={(v) => setGlobalSettings({...globalSettings, autoSwitchEnabled: v})} />
                       </div>
                      
                      <div className={globalSettings.autoSwitchEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}>
                          <Slider label={`CHANGE EVERY ${globalSettings.autoSwitchInterval} SECONDS`} value={globalSettings.autoSwitchInterval} min={5} max={60} step={1} onChange={(v) => setGlobalSettings({...globalSettings, autoSwitchInterval: v})} />
                      </div>
                  </div>

                  {/* Strobe */}
                  <div className="bg-red-900/10 border border-red-500/20 p-5 rounded-lg space-y-4">
                        <div className="flex justify-between items-start">
                           <div>
                                <h3 className="text-red-300 font-bold text-sm tracking-wide">BEAT STROBE</h3>
                                <p className="text-red-400/60 text-[10px] mt-1">Flashes the screen white on every X frame.</p>
                           </div>
                           <Switch checked={globalSettings.strobeEnabled} onChange={(v) => setGlobalSettings({...globalSettings, strobeEnabled: v})} />
                       </div>
                        <div className={globalSettings.strobeEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}>
                           <Slider label="FLASH INTERVAL (FRAMES)" value={globalSettings.strobeInterval} min={1} max={20} step={1} onChange={(v) => setGlobalSettings({...globalSettings, strobeInterval: v})} />
                        </div>
                  </div>

                  {/* Master Decay */}
                   <div className="space-y-2">
                        <h3 className="text-gray-300 font-bold text-sm tracking-wide mb-4">GLOBAL RENDER SETTINGS</h3>
                        <div className="bg-gray-900/50 p-4 rounded border border-gray-800">
                             <Slider label="TRAIL DECAY (MOTION BLUR)" value={globalSettings.decay} min={0.01} max={0.4} step={0.01} onChange={(v) => setGlobalSettings({...globalSettings, decay: v})} />
                        </div>
                   </div>
                   
                   <button onClick={resetSettings} className="w-full py-2 text-gray-500 hover:text-white text-[10px] border border-gray-800 hover:border-gray-500 rounded transition-all">
                       RESET GLOBAL DEFAULTS
                   </button>
              </div>
          )}

      </div>
    </div>
  );
};

// --- UI Components ---

const Label: React.FC<{children: React.ReactNode}> = ({children}) => (
    <div className="text-[9px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">{children}</div>
);

const MainActionButton: React.FC<{isActive: boolean, onClick: () => void, activeColor: string, label: string, subLabel: string}> = ({isActive, onClick, activeColor, label, subLabel}) => {
    const activeClass = activeColor === 'green' ? 'bg-green-500/10 border-green-500 text-green-400 shadow-[0_0_15px_rgba(74,222,128,0.1)]' 
        : 'bg-cyan-500/10 border-cyan-500 text-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.1)]';
    
    return (
        <button
            onClick={onClick}
            className={`flex-1 py-3 px-2 rounded-md border transition-all relative overflow-hidden group ${
                isActive ? activeClass : 'bg-gray-800 border-transparent text-gray-400 hover:bg-gray-700'
            }`}
        >
            <div className="relative z-10 flex flex-col items-center">
                <span className="font-bold text-xs tracking-wider">{label}</span>
                <span className="text-[8px] opacity-60 font-mono mt-0.5">{subLabel}</span>
            </div>
            {isActive && <div className={`absolute inset-0 opacity-20 animate-pulse bg-${activeColor}-500`}></div>}
        </button>
    )
}

const SourceButton: React.FC<{active: boolean, onClick: () => void, label: string}> = ({active, onClick, label}) => (
    <button 
        onClick={onClick} 
        className={`flex-1 py-1.5 text-[9px] font-bold rounded-sm transition-all ${active ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800'}`}
    >
        {label}
    </button>
);

const TabButton: React.FC<{active: boolean, onClick: () => void, label: string}> = ({active, onClick, label}) => (
    <button 
        className={`flex-1 py-4 text-[10px] font-bold tracking-widest transition-all border-b-2 ${active ? 'text-white border-blue-500 bg-gray-900/30' : 'text-gray-600 border-transparent hover:text-gray-400 hover:bg-gray-900/10'}`}
        onClick={onClick}
    >
        {label}
    </button>
);

const Switch: React.FC<{checked: boolean, onChange: (v: boolean) => void}> = ({checked, onChange: onChange}) => (
    <div 
        onClick={() => onChange(!checked)}
        className={`w-10 h-5 rounded-full relative cursor-pointer transition-colors ${checked ? 'bg-blue-500' : 'bg-gray-700'}`}
    >
        <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all duration-200 shadow-sm ${checked ? 'left-6' : 'left-1'}`} />
    </div>
);

const Slider: React.FC<{label: string, value: number, min: number, max: number, step: number, onChange: (v: number) => void}> = ({label, value, min, max, step, onChange}) => {
    return (
        <div className="space-y-2">
            <div className="flex justify-between items-end">
                <label className="text-gray-500 text-[9px] font-bold tracking-wider">{label}</label>
                <span className="text-blue-400 font-mono text-[10px] bg-blue-500/10 px-1.5 rounded">{value.toFixed(step < 1 ? 1 : 0)}</span>
            </div>
            <input 
                type="range" min={min} max={max} step={step} 
                value={value} 
                onChange={(e) => onChange(parseFloat(e.target.value))} 
                className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer hover:bg-gray-600 accent-blue-500"
            />
        </div>
    )
}

export default ControlPanel;