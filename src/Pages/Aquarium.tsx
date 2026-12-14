import React, { useEffect, useRef, useState } from 'react';
import { createScene, loadImages } from './aquarium/scene';
import { createRenderer } from './aquarium/renderer';
import '../Styles/aquarium.css';

type Mode = '2D' | '3D';

function useAquarium(paused: boolean) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>(() => localStorage.getItem('aquarium-mode') === '3D' ? '3D' : '2D');
  const [unavailable, setUnavailable] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [contextLost, setContextLost] = useState(false);
  const playback = useRef<() => void>();
  const stopped = useRef(paused);
  const time = useRef(0);
  const images = useRef<ReturnType<typeof loadImages>>();

  useEffect(() => {
    const canvas = canvasRef.current!;
    const lost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const restored = () => setContextLost(false);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, []);

  useEffect(() => {
    stopped.current = paused;
    playback.current?.();
  }, [paused]);

  useEffect(() => {
    if (contextLost) return;
    const canvas = canvasRef.current!;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    if (!gl) {
      setUnavailable(true);
      if (mode === '3D') {
        setMode('2D');
        return;
      }
    }
    let cancelled = false;
    let frame = 0;
    let last = 0;
    let width = 0;
    let height = 0;
    let scene: { draw(w: number, h: number, time: number): void; dispose(): void };
    const animate = (now: number) => {
      if (last) time.current += Math.min((now - last) / 1000, .1);
      last = now;
      scene.draw(width, height, time.current);
      if (!stopped.current) frame = requestAnimationFrame(animate);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (document.hidden) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      // Limit GPU cost on high-density screens and large monitors.
      const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(3200000 / (width * height)));
      if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
      if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
      animate(performance.now());
    };

    const observer = new ResizeObserver(sync);
    const start = async () => {
      setStatus('loading');
      if (mode === '3D') {
        const { createLowPoly } = await import('./aquarium/lowPoly');
        if (cancelled) return;
        scene = createLowPoly(gl!);
      } else {
        images.current ??= loadImages();
        const textures = await images.current;
        if (cancelled) return;
        const renderer = createRenderer(canvas, gl);
        scene = { draw: createScene(renderer, textures), dispose: renderer.dispose };
      }
      playback.current = sync;
      observer.observe(canvas);
      document.addEventListener('visibilitychange', sync);
      sync();
      setStatus('ready');
      localStorage.setItem('aquarium-mode', mode);
    };
    start().catch(error => {
      if (cancelled) return;
      console.warn('Aquarium failed to initialize', error);
      if (mode === '3D') {
        setUnavailable(true);
        setMode('2D');
      } else {
        setStatus('error');
      }
    });
    return () => {
      cancelled = true;
      playback.current = undefined;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      scene?.dispose();
    };
  }, [mode, contextLost]);

  return { canvasRef, status, mode, setMode, unavailable };
}

function createOceanAmbience() {
  const context = new AudioContext();
  const buffer = context.createBuffer(1, context.sampleRate * 8, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let previous = 0;
  for (let i = 0; i < samples.length; i++) {
    previous = (previous + .02 * (Math.random() * 2 - 1)) / 1.02;
    samples[i] = previous;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  source.connect(filter).connect(context.destination);
  source.start();
  return context;
}

const Aquarium: React.FC = () => {
  const container = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(() => localStorage.getItem('aquarium-muted') !== 'false');
  const [fullscreen, setFullscreen] = useState(false);
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { canvasRef, status, mode, setMode, unavailable } = useAquarium(paused);

  useEffect(() => {
    localStorage.setItem('aquarium-muted', String(muted));
    if (muted || !window.AudioContext) return;
    const audio = createOceanAmbience();
    // After a reload the browser can require a gesture before playing sound.
    const resume = () => {
      if (audio.state !== 'suspended') return;
      audio.resume().catch(error => {
        // Muting or leaving the page cancels any pending resume.
        if (audio.state !== 'closed') console.warn('Could not start ocean sounds', error);
      });
    };
    window.addEventListener('click', resume);
    window.addEventListener('keydown', resume);
    return () => {
      window.removeEventListener('click', resume);
      window.removeEventListener('keydown', resume);
      audio.close();
    };
  }, [muted]);

  useEffect(() => {
    const changed = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenEnabled) return;
    const change = document.fullscreenElement ? document.exitFullscreen() : container.current?.requestFullscreen();
    change?.catch(error => console.warn('Could not change fullscreen mode', error));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
      switch (event.key.toLowerCase()) {
        case 'm': setMuted(value => !value); break;
        case 'f': toggleFullscreen(); break;
        case ' ':
          if (event.target instanceof HTMLButtonElement) return;
          event.preventDefault();
          setPaused(value => !value);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const soundLabel = muted ? 'Unmute ocean sounds (M)' : 'Mute ocean sounds (M)';
  const motionLabel = paused ? 'Play aquarium (Space)' : 'Pause aquarium (Space)';
  const screenLabel = fullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)';

  return (
    <div className="aquarium-container" ref={container}>
      <canvas ref={canvasRef} className="aquarium-canvas"
        role="img" aria-label={mode + " aquarium with a sea turtle, manta ray, spotted stingray and tropical fish swimming over a coral reef"} />
      {status !== 'ready' && (
        <div className="aquarium-status" role="status">
          {status === 'loading' ? 'Loading reef…' : 'Could not load the aquarium. Reload to try again.'}
        </div>
      )}
      <div className="aquarium-controls">
        <div className="aquarium-mode" role="group" aria-label="Aquarium view">
          <button aria-pressed={mode === '2D'} onClick={() => setMode('2D')} title="Realistic reef">2D</button>
          <button aria-pressed={mode === '3D'} disabled={unavailable} onClick={() => setMode('3D')}
            title={unavailable ? '3D unavailable. This view requires WebGL 2.' : 'Low-poly reef'}>3D</button>
        </div>
        <button onClick={() => setMuted(!muted)} aria-label={soundLabel} title={soundLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 5L6 9H2v6h4l5 4Z" />
            <path d={muted ? 'M16 9l6 6m0-6-6 6' : 'M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14'} />
          </svg>
        </button>
        <button onClick={() => setPaused(!paused)} aria-label={motionLabel} title={motionLabel}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path stroke="none" fill="currentColor" d={paused ? 'M6 3.5v17L20 12Z' : 'M6 4h4v16H6zm8 0h4v16h-4z'} />
          </svg>
        </button>
        {document.fullscreenEnabled && (
          <button onClick={toggleFullscreen} aria-label={screenLabel} title={screenLabel}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={fullscreen ? 'M8 3v5H3m18 0h-5V3m0 18v-5h5M3 16h5v5' : 'M9 4H4v5m16 0V4h-5m0 16h5v-5M4 15v5h5'} />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

export default Aquarium;
