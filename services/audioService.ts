import { AudioSourceType } from '../types';

export class AudioService {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;

  async initialize(sourceType: AudioSourceType): Promise<void> {
    // cleanup previous
    this.cleanup();

    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.analyser = this.audioContext.createAnalyser();
    
    // Higher FFT size for better resolution, but smoothing for laser look
    this.analyser.fftSize = 2048; 
    this.analyser.smoothingTimeConstant = 0.85;

    try {
      if (sourceType === AudioSourceType.MICROPHONE) {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } else {
        // Capture system audio via screen sharing
        // Note: The user MUST check "Share system audio" in the browser dialog
        this.stream = await navigator.mediaDevices.getDisplayMedia({ 
          video: true, // Video is required to get audio in display media
          audio: true 
        });

        // Critical check: Did the user actually share audio?
        if (this.stream.getAudioTracks().length === 0) {
            this.cleanup();
            throw new Error("No system audio track detected. Please ensure 'Share system audio' is checked in the screen sharing dialog.");
        }
      }

      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.source.connect(this.analyser);

    } catch (err) {
      console.error("Error accessing audio source:", err);
      // Ensure we clean up if initialization fails partway
      this.cleanup();
      throw err;
    }
  }

  getFrequencyData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(0);
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);
    return dataArray;
  }

  getTimeDomainData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(0);
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteTimeDomainData(dataArray);
    return dataArray;
  }

  cleanup() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.audioContext) {
      if (this.audioContext.state !== 'closed') {
        this.audioContext.close();
      }
      this.audioContext = null;
    }
    this.analyser = null;
  }

  resume() {
    if (this.audioContext && this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
  }
}

export const audioService = new AudioService();