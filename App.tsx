
import React, { useState, useEffect, useCallback } from 'react';
import LaserCanvas from './components/LaserCanvas';
import ControlPanel from './components/ControlPanel';
import { audioService } from './services/audioService';
import { LaserLayer, VisualizerMode, NEON_COLORS, AudioSourceType, GlobalSettings, FrequencyBand } from './types';

const App: React.FC = () => {
  const [audioActive, setAudioActive] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [currentSource, setCurrentSource] = useState<AudioSourceType>(AudioSourceType.MICROPHONE);
  const [uiVisible, setUiVisible] = useState(true);
  
  // Default Layers
  const [layers, setLayers] = useState<LaserLayer[]>([
    {
      id: '1',
      name: 'Base Grid',
      enabled: true,
      mode: VisualizerMode.GRID_WAVE,
      band: FrequencyBand.BASS,
      color: NEON_COLORS.MAGENTA,
      sensitivity: 1.2,
      speed: 1.0,
      thickness: 2,
      bloom: 15,
      patternParams: { p1: 10, p2: 0.5 }
    },
    {
      id: '2',
      name: 'Mid Tunnel',
      enabled: true,
      mode: VisualizerMode.TUNNEL,
      band: FrequencyBand.MIDS,
      color: NEON_COLORS.CYAN,
      sensitivity: 1.5,
      speed: 2.0,
      thickness: 3,
      bloom: 20,
      patternParams: { p1: 5, p2: 1.0 }
    },
    {
      id: '3',
      name: 'High Sparkles',
      enabled: true,
      mode: VisualizerMode.SWARM,
      band: FrequencyBand.HIGHS,
      color: NEON_COLORS.YELLOW,
      sensitivity: 2.0,
      speed: 1.5,
      thickness: 2,
      bloom: 10,
      patternParams: { p1: 50, p2: 0.5 }
    }
  ]);

  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>({
    masterGain: 1.0,
    decay: 0.15,
    strobeEnabled: false,
    strobeInterval: 4,
    autoSwitchEnabled: false,
    autoSwitchInterval: 20
  });

  useEffect(() => {
    return () => {
      audioService.cleanup();
    };
  }, []);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f') {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(err => console.log(err));
        } else {
          document.exitFullscreen().catch(err => console.log(err));
        }
      }
      if (e.key.toLowerCase() === 'o') {
        setUiVisible(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Auto Switcher Logic (Loop Machine)
  useEffect(() => {
      let intervalId: ReturnType<typeof setInterval>;
      
      if (globalSettings.autoSwitchEnabled && (audioActive || isDemo)) {
          intervalId = setInterval(() => {
              setLayers(prevLayers => {
                  const modes = Object.values(VisualizerMode);
                  return prevLayers.map(layer => {
                      if (!layer.enabled) return layer;

                      // Pick a random mode, but try to make it different from current if possible
                      let randomMode = modes[Math.floor(Math.random() * modes.length)];
                      while(modes.length > 1 && randomMode === layer.mode) {
                          randomMode = modes[Math.floor(Math.random() * modes.length)];
                      }

                      // We ONLY change the visual Mode and Params.
                      // We DO NOT change the Frequency Band (Reactivity) or Color,
                      // preserving the user's "mix" structure (Bass layer stays Bass layer).
                      return {
                          ...layer,
                          mode: randomMode,
                          // Randomize params to make the "loop" feel different each time
                          patternParams: { 
                              p1: Math.random() * 20 + 5, 
                              p2: Math.random() + 0.5 
                          }
                      };
                  });
              });
          }, globalSettings.autoSwitchInterval * 1000);
      }

      return () => {
          if (intervalId) clearInterval(intervalId);
      };
  }, [globalSettings.autoSwitchEnabled, globalSettings.autoSwitchInterval, audioActive, isDemo]);

  const toggleAudio = async () => {
    if (isDemo) setIsDemo(false);

    if (audioActive) {
      audioService.cleanup();
      setAudioActive(false);
    } else {
      try {
        await audioService.initialize(currentSource);
        setAudioActive(true);
      } catch (e: any) {
        console.error("Audio init failed:", e);
        setAudioActive(false);
        
        if (e.name === 'NotAllowedError' || e.message.includes('Permission denied')) {
            alert("Permission denied. You must allow access to the microphone or system audio to use the visualizer.");
        } else if (e.message.includes('No system audio track')) {
            alert(e.message);
        } else {
            alert("Could not start audio. Please try again. Error: " + (e.message || "Unknown"));
        }
      }
    }
  };

  const toggleDemo = () => {
      if (audioActive) {
          audioService.cleanup();
          setAudioActive(false);
      }
      setIsDemo(!isDemo);
  };

  const handleSourceChange = async (source: AudioSourceType) => {
      if (isDemo) setIsDemo(false);
      try {
          audioService.cleanup();
          await audioService.initialize(source);
          setCurrentSource(source);
          setAudioActive(true);
      } catch (e: any) {
          console.error("Source switch failed:", e);
          setAudioActive(false);
          
          if (e.name === 'NotAllowedError' || e.message.includes('Permission denied')) {
            alert("Action cancelled or permission denied. Please allow access to use this audio source.");
          } else if (e.message.includes('No system audio track')) {
            alert(e.message);
          } else {
            alert("Audio source error: " + (e.message || "Unknown error"));
          }
      }
  };

  const triggerFullscreenPresentation = () => {
      setUiVisible(false);
      if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(err => console.log(err));
      }
  };

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      <LaserCanvas 
        isPlaying={audioActive}
        isDemo={isDemo}
        layers={layers}
        globalSettings={globalSettings}
      />
      
      {uiVisible && (
        <ControlPanel 
            layers={layers}
            setLayers={setLayers}
            globalSettings={globalSettings}
            setGlobalSettings={setGlobalSettings}
            onSourceChange={handleSourceChange}
            currentSource={currentSource}
            audioActive={audioActive}
            isDemo={isDemo}
            toggleAudio={toggleAudio}
            toggleDemo={toggleDemo}
            onClose={() => setUiVisible(false)}
            onFullscreen={triggerFullscreenPresentation}
        />
      )}
      
      {!uiVisible && (
         <div className="absolute bottom-5 right-5 text-gray-500/30 text-xs font-mono select-none pointer-events-none">
             PRESS 'O' FOR OPTIONS
         </div>
      )}
    </div>
  );
};

export default App;
