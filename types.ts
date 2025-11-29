

export enum VisualizerMode {
  OSCILLOSCOPE = 'OSCILLOSCOPE',
  SPECTRUM = 'SPECTRUM',
  LISSAJOUS = 'LISSAJOUS',
  TUNNEL = 'TUNNEL',
  PARTICLES = 'PARTICLES',
  GRID_WAVE = 'GRID_WAVE',
  PLEXUS = 'PLEXUS',
  SWARM = 'SWARM',
  MATRIX = 'MATRIX',
  ART_SKULL = 'ART_SKULL',
  ART_ATOM = 'ART_ATOM',
  ART_AI_FACE = 'ART_AI_FACE',
  ART_CUBE = 'ART_CUBE',
  ART_DNA = 'ART_DNA',
  ART_RETRO_SUN = 'ART_RETRO_SUN',
  ART_NEBULA = 'ART_NEBULA',
  ART_GEO_WORMHOLE = 'ART_GEO_WORMHOLE',
  ART_CRYSTAL = 'ART_CRYSTAL'
}

export enum AudioSourceType {
  MICROPHONE = 'MICROPHONE',
  SYSTEM_AUDIO = 'SYSTEM_AUDIO'
}

export enum FrequencyBand {
  ALL = 'ALL',
  BASS = 'BASS',
  MIDS = 'MIDS',
  HIGHS = 'HIGHS',
  NONE = 'NONE' // For static art
}

export interface LaserLayer {
  id: string;
  name: string;
  enabled: boolean;
  mode: VisualizerMode;
  band: FrequencyBand;
  color: string;
  sensitivity: number; // 0.1 to 5.0
  speed: number; // Animation speed
  thickness: number;
  bloom: number;
  patternParams: {
    p1: number; // Generic param 1 (e.g. grid density, particle count)
    p2: number; // Generic param 2 (e.g. shape sides, zoom speed)
  };
}

export interface GlobalSettings {
  masterGain: number; // 0.0 to 1.0 (opacity)
  decay: number; // Trail length
  strobeEnabled: boolean;
  strobeInterval: number; // Frames
  autoSwitchEnabled: boolean;
  autoSwitchInterval: number; // Seconds
}

export const NEON_COLORS = {
  GREEN: '#00ff00',
  CYAN: '#00ffff',
  MAGENTA: '#ff00ff',
  RED: '#ff0000',
  YELLOW: '#ffff00',
  WHITE: '#ffffff',
  ELECTRIC_BLUE: '#2c2cff',
  ORANGE: '#ffaa00',
  PURPLE: '#9d00ff',
  PINK: '#ff69b4',
  LIME: '#ccff00'
};