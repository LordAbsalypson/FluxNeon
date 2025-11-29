

import React, { useEffect, useRef } from 'react';
import { audioService } from '../services/audioService';
import { LaserLayer, VisualizerMode, GlobalSettings, FrequencyBand } from '../types';

interface LaserCanvasProps {
  isPlaying: boolean;
  isDemo: boolean;
  layers: LaserLayer[];
  globalSettings: GlobalSettings;
}

// Physics Particle Interface
interface Particle { 
    x: number; 
    y: number; 
    z: number;
    vx: number; 
    vy: number; 
    vz: number;
    life: number;
    maxLife: number;
}

const LaserCanvas: React.FC<LaserCanvasProps> = ({ isPlaying, isDemo, layers, globalSettings }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const timeRef = useRef<number>(0);
  
  // Refs to hold latest props without triggering re-renders of the loop
  const layersRef = useRef(layers);
  const settingsRef = useRef(globalSettings);

  // Persistent state for modes that need history
  const swarmRef = useRef<Particle[]>([]);
  const matrixRef = useRef<number[]>([]); 
  
  // Audio Analysis State
  const volumeHistoryRef = useRef<number[]>(new Array(60).fill(10)); // 1 sec history approx

  // Update Refs when props change
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    settingsRef.current = globalSettings;
  }, [globalSettings]);

  // --- Audio Helpers ---

  const getBandData = (freqData: Uint8Array, band: FrequencyBand): number => {
      const len = freqData.length;
      if (len === 0) return 0;
      if (band === FrequencyBand.NONE) return 0; // No reaction
      
      let start = 0;
      let end = len;
      
      if (band === FrequencyBand.BASS) { end = Math.floor(len * 0.15); }
      else if (band === FrequencyBand.MIDS) { start = Math.floor(len * 0.15); end = Math.floor(len * 0.7); }
      else if (band === FrequencyBand.HIGHS) { start = Math.floor(len * 0.7); }

      if (end <= start) return 0;

      let sum = 0;
      for (let i = start; i < end; i++) sum += freqData[i];
      return (sum / (end - start)) || 0;
  };

  const updateAutoGain = (currentVolume: number) => {
      // Add current volume to history
      volumeHistoryRef.current.push(currentVolume);
      if (volumeHistoryRef.current.length > 120) volumeHistoryRef.current.shift(); // Keep ~2 seconds

      // Calculate average volume
      const sum = volumeHistoryRef.current.reduce((a, b) => a + b, 0);
      const avg = sum / volumeHistoryRef.current.length;
      
      // Calculate Gain Multiplier
      // Target average is roughly 40 (out of 255). 
      const target = 40;
      let gain = target / (avg + 1); // +1 to avoid div by zero
      
      return Math.min(Math.max(gain, 0.4), 4.0);
  };

  // --- Rendering Loop ---

  const renderFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false }); // Optimize for no transparency in backing store
    if (!ctx) return;

    const currentLayers = layersRef.current;
    const settings = settingsRef.current;

    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;

    frameCountRef.current++;
    timeRef.current += 0.01;

    // 1. Clear Screen with Fade (Trails)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${1 - settings.decay})`;
    ctx.fillRect(0, 0, width, height);

    // Global Strobe
    if (settings.strobeEnabled && frameCountRef.current % settings.strobeInterval === 0) {
         ctx.fillStyle = 'rgba(255,255,255,0.08)';
         ctx.fillRect(0,0, width, height);
    }

    if (!isPlaying && !isDemo) {
       requestRef.current = requestAnimationFrame(renderFrame);
       return;
    }

    // 2. Data Acquisition
    let timeData: Uint8Array;
    let freqData: Uint8Array;

    if (isDemo) {
        const t = timeRef.current;
        freqData = new Uint8Array(128).map((_, i) => Math.abs(Math.sin(i * 0.1 + t) * 150 + (Math.sin(t*2)>0.8 ? 80 : 0)));
        timeData = new Uint8Array(128).map((_, i) => 128 + Math.sin(i*0.2 + t*2)*50);
    } else {
        timeData = audioService.getTimeDomainData();
        freqData = audioService.getFrequencyData();
    }

    // Calculate Overall Volume for Pulse & AGC
    let currentVolume = 0;
    if (freqData.length > 0) {
        const step = Math.ceil(freqData.length / 50); 
        let sum = 0;
        let count = 0;
        for(let i = 0; i < freqData.length; i+=step) {
            sum += freqData[i];
            count++;
        }
        currentVolume = sum / count;
    }

    // Auto Gain Control
    const sensitivityMultiplier = updateAutoGain(currentVolume);

    // Global Pulse
    let pulseScale = 1.0 + ((currentVolume * sensitivityMultiplier) / 255) * 0.05;

    // 3. Render Layers
    ctx.globalCompositeOperation = 'screen'; 
    ctx.save();
    
    // Apply Global Pulse
    ctx.translate(centerX, centerY);
    ctx.scale(pulseScale, pulseScale);
    ctx.translate(-centerX, -centerY);

    currentLayers.forEach(layer => {
        if (!layer.enabled) return;

        // Band Filtering & Reactivity
        const rawBandEnergy = getBandData(freqData, layer.band);
        // Apply AGC and Sensitivity
        const bandEnergy = (rawBandEnergy / 255.0) * layer.sensitivity * sensitivityMultiplier; 
        
        const speed = layer.speed;
        
        // --- Batch Rendering Setup ---
        const path = new Path2D();
        
        // Transform for this layer (default is identity/centered)
        // Some art modes use local coordinates (0,0) and need translation/scale during stroke
        let renderTransform = { x: 0, y: 0, scale: 1, rotation: 0 };
        
        // --- GEOMETRY GENERATION ---

        if (layer.mode === VisualizerMode.GRID_WAVE) {
            const gridSize = layer.patternParams.p1 || 15;
            const spacing = width / gridSize;
            const tilt = 0.6; 
            const horizonY = centerY - (height * 0.2);
            
            // Rotation Params
            const rotationSpeed = speed * 0.2;
            const rotAngle = Math.sin(timeRef.current * rotationSpeed) * 0.3; // Swing back and forth
            const cosR = Math.cos(rotAngle);
            const sinR = Math.sin(rotAngle);

            const project = (x: number, y: number, z: number) => {
                const rx = (x - centerX) * cosR - (z * 100) * sinR;
                const depth = z / 20; 
                const perspective = Math.pow(depth, 3);
                
                const sx = centerX + rx * perspective * 2; 
                const sy = horizonY + (height * perspective * tilt) + (y * perspective);
                return { x: sx, y: sy };
            };

            for(let x = 0; x <= gridSize; x++) {
                const xBase = (x - gridSize/2) * spacing * 2; 
                let started = false;
                for(let z = 0; z < 20; z++) {
                    const waveIdx = (x + z + Math.floor(timeRef.current * 10 * speed)) % timeData.length;
                    const waveHeight = (timeData[waveIdx] - 128) * (1 + bandEnergy) * 2;
                    const pt = project(xBase + centerX, -waveHeight, z);
                    
                    if (z === 0) { path.moveTo(pt.x, pt.y); started = true; } 
                    else if (started) { path.lineTo(pt.x, pt.y); }
                }
            }
            // Horizontal lines logic omitted for brevity, similar projection
            const offset = (timeRef.current * speed * 5) % 1;
            for(let z = 0; z < 20; z++) {
                 const depthVal = z + offset;
                 if (depthVal > 19.5) continue;
                 const perspective = Math.pow(depthVal/20, 3);
                 const idx = Math.floor((z/20) * freqData.length * 0.5);
                 const freqBump = freqData[idx] * bandEnergy * perspective * 0.5;
                 let started = false;
                 for(let i=0; i<=gridSize; i++) {
                     const xBase = (i - gridSize/2) * spacing * 2;
                     const pt = project(xBase + centerX, -freqBump, depthVal);
                     if (!started) { path.moveTo(pt.x, pt.y); started = true; }
                     else { path.lineTo(pt.x, pt.y); }
                 }
            }
        }

        else if (layer.mode === VisualizerMode.TUNNEL) {
            const rings = layer.patternParams.p1 || 10;
            const segments = 16;
            const maxDepth = 1000;
            const t = timeRef.current * speed * 200;

            for(let s = 0; s < segments; s++) {
                const angleBase = (s / segments) * Math.PI * 2;
                let started = false;
                for(let z = 0; z < rings * 4; z++) {
                    const depth = (z * 100 + t) % maxDepth;
                    const perspective = 300 / (300 + depth);
                    const twist = depth * 0.002 * Math.sin(timeRef.current * 0.5);
                    const angle = angleBase + twist;
                    const radius = 600 + (Math.sin(depth * 0.01 + timeRef.current) * 100 * bandEnergy); 
                    const x = centerX + Math.cos(angle) * radius * perspective;
                    const y = centerY + Math.sin(angle) * radius * perspective;
                    if (depth > maxDepth - 50) { started = false; continue; }
                    if (!started || z === 0) { path.moveTo(x, y); started = true; }
                    else { path.lineTo(x, y); }
                }
            }
        }

        else if (layer.mode === VisualizerMode.SWARM) {
            const count = Math.floor(layer.patternParams.p1 || 100);
            if (swarmRef.current.length !== count) {
                swarmRef.current = Array(count).fill(0).map(() => ({
                    x: (Math.random() - 0.5) * width,
                    y: (Math.random() - 0.5) * height,
                    z: Math.random() * 500,
                    vx: 0, vy: 0, vz: 0,
                    life: Math.random(),
                    maxLife: 0.5 + Math.random()
                }));
            }
            const centerGravity = 0.5;
            swarmRef.current.forEach(p => {
                const dx = -p.x;
                const dy = -p.y;
                const dist = Math.sqrt(dx*dx + dy*dy) + 1;
                const ox = -dy; const oy = dx;
                const kick = bandEnergy * 50; 
                p.vx += (dx / dist) * centerGravity + (ox / dist) * 0.5;
                p.vy += (dy / dist) * centerGravity + (oy / dist) * 0.5;
                if (kick > 10) { p.vx -= (dx / dist) * kick * 0.5; p.vy -= (dy / dist) * kick * 0.5; }
                p.vx *= 0.96; p.vy *= 0.96;
                p.x += p.vx * speed; p.y += p.vy * speed;
                p.z -= speed * 5;
                if (p.z < 1) p.z = 1000;
                const scale = 500 / (500 + p.z);
                const sx = centerX + p.x * scale;
                const sy = centerY + p.y * scale;
                path.moveTo(sx, sy);
                path.lineTo(sx - p.vx * scale * 2, sy - p.vy * scale * 2);
            });
        }
        
        // --- NEW ART MODES ---
        
        else if (layer.mode === VisualizerMode.ART_NEBULA) {
            const rings = 12 * (layer.patternParams.p1 / 50);
            const maxRad = 400 * (1 + bandEnergy * 0.5);
            const t = timeRef.current * speed * 0.5;

            // Draw concentric distorted rings
            for (let i = 0; i < rings; i++) {
                const baseR = (i / rings) * maxRad;
                const variance = 40 + bandEnergy * 50;
                
                // Per-ring rotation
                const rot = t * (i % 2 === 0 ? 1 : -1) * 0.2;
                
                // Draw Loop
                const segments = 60;
                for (let j = 0; j <= segments; j++) {
                    const a = (j / segments) * Math.PI * 2;
                    // Deform radius with sine waves
                    const r = baseR + Math.sin(a * 5 + t + i) * variance + Math.cos(a * 3 - t) * (variance * 0.5);
                    
                    const x = centerX + Math.cos(a + rot) * r;
                    const y = centerY + Math.sin(a + rot) * r * 0.6; // Flattened (elliptical)
                    
                    if (j === 0) path.moveTo(x, y);
                    else path.lineTo(x, y);
                }
            }
        }

        else if (layer.mode === VisualizerMode.ART_GEO_WORMHOLE) {
            const sides = Math.floor(Math.max(3, layer.patternParams.p2 * 2 + 3)); // 3 to 13 sides
            const depthSteps = 20;
            const t = timeRef.current * speed;
            const maxDepth = 1000;

            for (let i = 0; i < depthSteps; i++) {
                // Moving Z
                const z = (i * 50 + t * 200) % maxDepth;
                const perspective = 300 / (300 + z);
                const radius = 800 * perspective;
                const rot = z * 0.005 + t; // Twist

                // Draw Polygon
                for (let j = 0; j <= sides; j++) {
                    const a = (j / sides) * Math.PI * 2 + rot;
                    
                    // Add some audio reactivity to radius
                    const r = radius * (1 + bandEnergy * (Math.sin(a * 3)*0.2));
                    
                    const x = centerX + Math.cos(a) * r;
                    const y = centerY + Math.sin(a) * r;

                    if (j === 0) path.moveTo(x, y);
                    else path.lineTo(x, y);
                }
            }
        }

        else if (layer.mode === VisualizerMode.ART_CRYSTAL) {
             const shards = Math.floor(layer.patternParams.p1 / 5) + 5; // 5 to 25 shards
             const maxLen = 300;
             const t = timeRef.current * speed * 0.5;
             
             for(let i=0; i<shards; i++) {
                 const angle = (i / shards) * Math.PI * 2 + t;
                 // Use deterministic "random" based on index
                 const seed = (i * 123.45) % 1;
                 const l = maxLen * (0.3 + seed * 0.7) * (1 + bandEnergy * 1.5);
                 
                 // Base points (close to center)
                 const bx1 = centerX + Math.cos(angle - 0.1) * 20;
                 const by1 = centerY + Math.sin(angle - 0.1) * 20;
                 const bx2 = centerX + Math.cos(angle + 0.1) * 20;
                 const by2 = centerY + Math.sin(angle + 0.1) * 20;

                 // Tip point
                 const tx = centerX + Math.cos(angle) * l;
                 const ty = centerY + Math.sin(angle) * l;

                 path.moveTo(bx1, by1);
                 path.lineTo(tx, ty);
                 path.lineTo(bx2, by2);
                 path.lineTo(bx1, by1); 
             }
             
             // Core Energy
             const coreR = 30 * (1 + bandEnergy);
             path.moveTo(centerX + coreR, centerY);
             path.arc(centerX, centerY, coreR, 0, Math.PI * 2);
        }

        else if (layer.mode === VisualizerMode.ART_SKULL) {
            // Setup Transform
            const scale = 3 * layer.patternParams.p1 / 50; 
            renderTransform.x = centerX;
            renderTransform.y = centerY - 15;
            renderTransform.scale = scale;
            
            const jawOpen = bandEnergy * 30;
            
            // Draw in local coords relative to renderTransform origin
            
            // Cranium
            path.moveTo(-40, -10);
            path.arc(0, -30, 50, Math.PI - 0.5, 0.5); // Top dome
            path.lineTo(40, 10);
            path.lineTo(30, 40); // Cheek R
            path.lineTo(-30, 40); // Cheek L
            path.lineTo(-40, 10);
            path.closePath();

            // Jaw (reacts to audio)
            path.moveTo(-30, 40);
            path.lineTo(-20, 70 + jawOpen);
            path.lineTo(20, 70 + jawOpen);
            path.lineTo(30, 40);

            // Eyes
            path.moveTo(-15, -10);
            path.arc(-20, -10, 12, 0, Math.PI * 2);
            path.moveTo(32, -10);
            path.arc(20, -10, 12, 0, Math.PI * 2);

            // Nose
            path.moveTo(0, 10);
            path.lineTo(-5, 25);
            path.lineTo(5, 25);
            path.closePath();
        }
        else if (layer.mode === VisualizerMode.ART_CUBE) {
             renderTransform.x = centerX;
             renderTransform.y = centerY;
             renderTransform.scale = 1.5 * layer.patternParams.p1 / 10 * (1 + bandEnergy * 0.3);

             const t = timeRef.current * speed * 0.5;
             const vertices = [
                 [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
                 [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]
             ];

             const edges = [
                 [0,1], [1,2], [2,3], [3,0], // back face
                 [4,5], [5,6], [6,7], [7,4], // front face
                 [0,4], [1,5], [2,6], [3,7]  // connecting lines
             ];
             
             // Rotation Matrices
             const rotate = (v: number[]) => {
                 let x = v[0], y = v[1], z = v[2];
                 // Rotate Y
                 let tx = x * Math.cos(t) - z * Math.sin(t);
                 let tz = x * Math.sin(t) + z * Math.cos(t);
                 x = tx; z = tz;
                 // Rotate X
                 let ty = y * Math.cos(t*0.5) - z * Math.sin(t*0.5);
                 tz = y * Math.sin(t*0.5) + z * Math.cos(t*0.5);
                 y = ty; z = tz;
                 return [x, y, z];
             };

             const projected = vertices.map(v => {
                 const rv = rotate(v);
                 const dist = 4;
                 const z = 1 / (dist - rv[2]);
                 return [rv[0] * z * 200, rv[1] * z * 200];
             });

             edges.forEach(edge => {
                 const start = projected[edge[0]];
                 const end = projected[edge[1]];
                 path.moveTo(start[0], start[1]);
                 path.lineTo(end[0], end[1]);
             });
             
             // Inner Cube (Hypercube effect)
             const innerScale = 0.5;
             edges.forEach(edge => {
                 const start = projected[edge[0]];
                 const end = projected[edge[1]];
                 path.moveTo(start[0] * innerScale, start[1] * innerScale);
                 path.lineTo(end[0] * innerScale, end[1] * innerScale);
                 // Connect inner to outer
                 path.moveTo(start[0], start[1]);
                 path.lineTo(start[0] * innerScale, start[1] * innerScale);
             });
        }

        else if (layer.mode === VisualizerMode.ART_DNA) {
             renderTransform.x = centerX;
             renderTransform.y = centerY;
             renderTransform.scale = 1.0 * layer.patternParams.p1 / 10;
             renderTransform.rotation = Math.PI / 4;

             const len = 30; // pairs
             const t = timeRef.current * speed * 2;
             const widthSep = 40 + bandEnergy * 20;

             for(let i = -len; i <= len; i++) {
                 const y = i * 15;
                 const angle = (i * 0.2) + t;
                 const x1 = Math.sin(angle) * widthSep;
                 const x2 = Math.sin(angle + Math.PI) * widthSep;
                 
                 // Draw strands
                 if (i > -len) {
                    const prevY = (i-1) * 15;
                    const prevAngle = ((i-1) * 0.2) + t;
                    const prevX1 = Math.sin(prevAngle) * widthSep;
                    const prevX2 = Math.sin(prevAngle + Math.PI) * widthSep;
                    
                    path.moveTo(prevX1, prevY); path.lineTo(x1, y);
                    path.moveTo(prevX2, prevY); path.lineTo(x2, y);
                 }

                 // Draw rung
                 path.moveTo(x1, y);
                 path.lineTo(x2, y);
             }
        }

        else if (layer.mode === VisualizerMode.ART_RETRO_SUN) {
             renderTransform.x = centerX;
             renderTransform.y = centerY;
             renderTransform.scale = 2.0 * layer.patternParams.p1 / 20;

             const r = 100;

             // Manually draw horizontal chords
             const yStart = -r;
             const yEnd = r;
             const steps = 20;
             for(let i=0; i<steps; i++) {
                 const y = yStart + (i/steps) * 2 * r;
                 // Calculate x width at this y
                 const xLen = Math.sqrt(r*r - y*y);
                 if (isNaN(xLen)) continue;
                 
                 // Bottom half gets gaps
                 if (y > 0) {
                      // const gap = (y / r) * 10 * (1 + bandEnergy); 
                      if (i % 2 === 0) {
                          path.moveTo(-xLen, y);
                          path.lineTo(xLen, y);
                      }
                 } else {
                     // Top half solid-ish (lines close together)
                     path.moveTo(-xLen, y);
                     path.lineTo(xLen, y);
                 }
             }
             // Outline
             path.moveTo(r, 0);
             path.arc(0, 0, r, 0, Math.PI*2);
        }


        else if (layer.mode === VisualizerMode.ART_ATOM) {
            // Spinning Nucleus
            const radius = 100 * (layer.patternParams.p1 / 50);
            const rot = timeRef.current * speed;
            
            // 3 Orbits
            for(let i=0; i<3; i++) {
                const ang = (Math.PI / 3) * i;
                // const rx = Math.cos(ang);
                // const ry = Math.sin(ang);
                
                // Draw Ellipse via Loop
                for(let a=0; a<=6.28; a+=0.1) {
                    const ex = Math.cos(a + rot) * radius;
                    const ey = Math.sin(a + rot) * radius * 0.3;
                    
                    const x = centerX + ex * Math.cos(ang) - ey * Math.sin(ang);
                    const y = centerY + ex * Math.sin(ang) + ey * Math.cos(ang);
                    
                    if(a===0) path.moveTo(x,y);
                    else path.lineTo(x,y);
                }
                
                // Electron
                const electronAng = (timeRef.current * speed * 2) + (i*2);
                const ex = Math.cos(electronAng) * radius;
                const ey = Math.sin(electronAng) * radius * 0.3;
                const px = centerX + ex * Math.cos(ang) - ey * Math.sin(ang);
                const py = centerY + ex * Math.sin(ang) + ey * Math.cos(ang);
                
                path.moveTo(px+5, py);
                path.arc(px, py, 5, 0, Math.PI*2);
            }
            
            // Nucleus (Reactive)
            const nucRad = 15 + bandEnergy * 20;
            path.moveTo(centerX + nucRad, centerY);
            path.arc(centerX, centerY, nucRad, 0, Math.PI*2);
        }

        else if (layer.mode === VisualizerMode.ART_AI_FACE) {
             renderTransform.x = centerX;
             renderTransform.y = centerY;
             renderTransform.scale = 2 * layer.patternParams.p1 / 50;
             
             // Hexagon Head outline
             for(let i=0; i<=6; i++) {
                 const a = (i/6) * Math.PI * 2;
                 const r = 80;
                 const x = Math.cos(a) * r;
                 const y = Math.sin(a) * r * 1.2;
                 if(i===0) path.moveTo(x,y);
                 else path.lineTo(x,y);
             }
             
             // Visor (Cylon / Robocop style)
             path.moveTo(-50, -20);
             path.lineTo(50, -20);
             path.lineTo(40, 0);
             path.lineTo(-40, 0);
             path.closePath();
             
             // Scanning Eye line
             const scanX = Math.sin(timeRef.current * speed * 4) * 30;
             path.moveTo(scanX - 5, -10);
             path.lineTo(scanX + 5, -10);
             
             // Audio Mouth
             const mouthW = 20 + bandEnergy * 40;
             const mouthH = 5 + bandEnergy * 10;
             path.rect(-mouthW/2, 40, mouthW, mouthH);
             
             // Circuit lines
             path.moveTo(-80, -40); path.lineTo(-50, -20);
             path.moveTo(80, -40); path.lineTo(50, -20);
        }

        else if (layer.mode === VisualizerMode.MATRIX) {
            const p2 = Math.max(0.5, layer.patternParams.p2); 
            const fontSize = 16 * p2;
            const columns = Math.floor(width / fontSize);
            
            if (matrixRef.current.length !== columns) {
                const safeColumns = (Number.isFinite(columns) && columns > 0 && columns < 10000) ? columns : 0;
                matrixRef.current = Array(safeColumns).fill(0).map(() => Math.random() * height);
            }

            // Direct render for text
            ctx.font = `bold ${fontSize}px monospace`;
            ctx.fillStyle = layer.color;
            ctx.shadowBlur = layer.bloom;
            ctx.shadowColor = layer.color;
            
            matrixRef.current.forEach((y, i) => {
                if (y > -50 && y < height + 50) {
                    const char = String.fromCharCode(0x30A0 + (i * 7 + Math.floor(timeRef.current)) % 96);
                    ctx.fillText(char, i * fontSize, y);
                }
                const dropSpeed = (fontSize * speed * 0.5) + (bandEnergy * fontSize * 2);
                matrixRef.current[i] += dropSpeed;
                if (matrixRef.current[i] > height) matrixRef.current[i] = -Math.random() * height * 0.5;
            });
            return;
        }

        else if (layer.mode === VisualizerMode.PLEXUS) {
             const nodes = 40; 
             const t = timeRef.current * speed;
             const pts: {x:number, y:number}[] = [];
             for(let i=0; i<nodes; i++) {
                 const ang = (i/nodes) * Math.PI * 2 + t * 0.2;
                 const baseRad = Math.min(width,height) * 0.35;
                 const rad = baseRad + (Math.sin(i*3 + t)*50);
                 const aud = (freqData[i*2] || 0) * bandEnergy; 
                 pts.push({ x: centerX + Math.cos(ang) * (rad + aud), y: centerY + Math.sin(ang) * (rad + aud) });
             }
             for(let i=0; i<nodes; i++) {
                 for(let j=i+1; j<nodes; j++) {
                     const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
                     if(d < 200) { path.moveTo(pts[i].x, pts[i].y); path.lineTo(pts[j].x, pts[j].y); }
                 }
             }
        }
        
        else if (layer.mode === VisualizerMode.OSCILLOSCOPE) {
              const sliceWidth = width / timeData.length;
              let x = 0;
              path.moveTo(x, centerY);
              for (let i = 0; i < timeData.length; i++) {
                const v = timeData[i] / 128.0; 
                const y = centerY + (v - 1) * height * 0.5 * (1 + bandEnergy);
                path.lineTo(x, y);
                x += sliceWidth;
              }
        }
        
        else if (layer.mode === VisualizerMode.SPECTRUM) {
             const bufferLength = freqData.length;
             const barWidth = (width / bufferLength);
             let x = 0;
             for(let i = 0; i < bufferLength; i++) {
                const barHeight = (freqData[i] / 255) * (height * 0.5) * (1 + bandEnergy);
                path.moveTo(x, height);
                path.lineTo(x, height - barHeight);
                x += barWidth;
             }
        }
        
        else if (layer.mode === VisualizerMode.LISSAJOUS) {
             const p1 = layer.patternParams.p1 || 3;
             const p2 = layer.patternParams.p2 || 2;
             const segments = 200;
             const scale = Math.min(width, height) * 0.4 * (1 + bandEnergy * 0.5);
             const t = timeRef.current * speed;
             let started = false;
             for(let i=0; i<=segments; i++) {
                 const delta = (i/segments) * Math.PI * 2;
                 const x = centerX + Math.sin(delta * p1 + t) * scale;
                 const y = centerY + Math.sin(delta * p2) * scale;
                 if (!started) { path.moveTo(x, y); started = true; }
                 else { path.lineTo(x, y); }
             }
        }

        // --- BATCH DRAW EXECUTION ---
        
        ctx.save();
        // Apply Layer Transform (for centered art modes)
        if (renderTransform.x !== 0 || renderTransform.y !== 0 || renderTransform.scale !== 1 || renderTransform.rotation !== 0) {
             ctx.translate(renderTransform.x, renderTransform.y);
             ctx.rotate(renderTransform.rotation);
             ctx.scale(renderTransform.scale, renderTransform.scale);
        }

        // 1. Draw Glow (Thick, Blurred, Colored)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowBlur = layer.bloom;
        ctx.shadowColor = layer.color;
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.thickness;
        ctx.stroke(path);

        // 2. Draw Core (Thin, Bright, No Blur)
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = Math.max(1, layer.thickness / 3);
        ctx.stroke(path);
        
        ctx.restore();

    }); // End Layer Loop

    ctx.restore();

    requestRef.current = requestAnimationFrame(renderFrame);
  };

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    
    if (!requestRef.current) {
        requestRef.current = requestAnimationFrame(renderFrame);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      requestRef.current = 0;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isDemo]); 

  return (
    <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full z-0 block" />
  );
};

export default LaserCanvas;