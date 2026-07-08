import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface SceneController {
  currentPitch: number;
  currentYaw: number;
  targetPitch: number;
  targetYaw: number;
  dragging: boolean;
  snapToOrigin: boolean;
  invalidate: (() => void) | null;
}

interface PointerPosition {
  x: number;
  y: number;
}

const DEFAULT_CONTROLLER: SceneController = {
  currentPitch: 0,
  currentYaw: 0,
  targetPitch: 0,
  targetYaw: 0,
  dragging: false,
  snapToOrigin: false,
  invalidate: null,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const createBoxGradientTexture = (start: string, middle: string, end: string) => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建盒体渐变纹理');

  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, start);
  gradient.addColorStop(0.52, middle);
  gradient.addColorStop(1, end);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.globalAlpha = 0.16;
  for (let line = -canvas.height; line < canvas.width; line += 42) {
    context.fillStyle = line % 84 === 0 ? '#6a247a' : '#160a25';
    context.fillRect(line, 0, 18, canvas.height * 2);
    context.setTransform(1, -0.55, 0, 1, 0, 0);
  }
  context.resetTransform();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

const useDisposableTexture = <T extends THREE.Texture>(factory: () => T) => {
  const texture = useMemo(factory, [factory]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
};

const SceneRig: React.FC<{
  controller: React.MutableRefObject<SceneController>;
  reduceMotion: boolean;
}> = ({ controller, reduceMotion }) => {
  const groupRef = useRef<THREE.Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);

  useEffect(() => {
    controller.current.invalidate = invalidate;
    invalidate();
    return () => {
      controller.current.invalidate = null;
    };
  }, [controller, invalidate]);

  useFrame((stateFiber, delta) => {
    const state = controller.current;

    if (!state.dragging && !reduceMotion) {
      const time = stateFiber.clock.getElapsedTime();
      state.targetYaw = Math.sin(time * 0.5) * 0.25;
      state.targetPitch = Math.cos(time * 0.4) * 0.04;
    }

    if (state.snapToOrigin) {
      state.currentPitch = 0;
      state.currentYaw = 0;
      state.snapToOrigin = false;
    } else {
      state.currentPitch = THREE.MathUtils.damp(state.currentPitch, state.targetPitch, 2.2, delta);
      state.currentYaw = THREE.MathUtils.damp(state.currentYaw, state.targetYaw, 2.2, delta);
    }

    if (groupRef.current) {
      groupRef.current.rotation.x = state.currentPitch;
      groupRef.current.rotation.y = state.currentYaw;
    }

    const stillMoving = state.dragging
      || !reduceMotion
      || Math.abs(state.currentPitch - state.targetPitch) > 0.00035
      || Math.abs(state.currentYaw - state.targetYaw) > 0.00035;
    if (stillMoving) invalidate();
  });

  const compact = size.width < 980;
  const position: [number, number, number] = compact ? [0, 0.15, 0.45] : [-2.9, -0.1, 0.55];
  const scale = compact ? 0.78 : 1.15;

  return (
    <group ref={groupRef} position={position} scale={scale}>
      <BoardGameBox controller={controller} />
    </group>
  );
};

const BoardGameBox: React.FC<{ controller: React.MutableRefObject<SceneController> }> = ({ controller }) => {
  const { gl } = useThree();
  const [frontTexture, leftTexture] = useLoader(THREE.TextureLoader, [
    '/assets/board-box-front.png',
    '/assets/board-box-left.png',
  ]);
  const rightTexture = useDisposableTexture(useCallback(
    () => createBoxGradientTexture('#080307', '#2c1b38', '#290132'),
    [],
  ));
  const edgeTexture = useDisposableTexture(useCallback(
    () => createBoxGradientTexture('#10081f', '#41053f', '#06050d'),
    [],
  ));

  useEffect(() => {
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const texture of [frontTexture, leftTexture]) {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
    }
  }, [frontTexture, gl, leftTexture]);

  return (
    <mesh 
      rotation={[0.035, 0.65, -0.018]}
    >
      <boxGeometry args={[2.55, 4.08, 0.67]} />
      <meshStandardMaterial attach="material-0" map={rightTexture} roughness={0.45} metalness={0.05} />
      <meshStandardMaterial
        attach="material-1"
        map={leftTexture}
        emissiveMap={leftTexture}
        emissive="#ffffff"
        emissiveIntensity={0.85}
        roughness={0.35}
        metalness={0.1}
      />
      <meshStandardMaterial attach="material-2" map={edgeTexture} roughness={0.5} metalness={0.05} />
      <meshStandardMaterial attach="material-3" map={edgeTexture} roughness={0.5} metalness={0.05} />
      <meshStandardMaterial
        attach="material-4"
        map={frontTexture}
        emissiveMap={frontTexture}
        emissive="#ffffff"
        emissiveIntensity={0.85}
        roughness={0.35}
        metalness={0.1}
      />
      <meshStandardMaterial attach="material-5" map={rightTexture} roughness={0.45} metalness={0.05} />
    </mesh>
  );
};

const HomeSceneCanvas: React.FC<{
  controller: React.MutableRefObject<SceneController>;
  reduceMotion: boolean;
}> = ({ controller, reduceMotion }) => (
  <Canvas
    className="home-scene3d__canvas"
    camera={{ position: [0, 0.18, 9.6], fov: 40, near: 0.1, far: 80 }}
    dpr={[1, 1.5]}
    frameloop="demand"
    gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    fallback={<div className="home-scene3d__fallback" />}
    onCreated={({ gl }) => {
      gl.setClearColor('#000000', 0);
    }}
  >
    <ambientLight color="#ffffff" intensity={0.85} />
    <directionalLight 
      color="#ffffff" 
      intensity={2.8} 
      position={[-5, 8, 5]} 
    />
    <spotLight 
      color="#ffffff" 
      intensity={20} 
      position={[4, 6, 6]} 
      angle={0.6} 
      penumbra={0.9} 
      distance={20} 
    />
    <SceneRig controller={controller} reduceMotion={reduceMotion} />
  </Canvas>
);

export const HomeScene3D: React.FC = () => {
  const controller = useRef<SceneController>({ ...DEFAULT_CONTROLLER });
  const pointerPosition = useRef<PointerPosition>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceMotion(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  const requestFrame = () => controller.current.invalidate?.();

  const resetScene = useCallback(() => {
    controller.current.dragging = false;
    controller.current.targetPitch = 0;
    controller.current.targetYaw = 0;
    controller.current.snapToOrigin = reduceMotion;
    setIsDragging(false);
    requestFrame();
  }, [reduceMotion]);

  useEffect(() => {
    const handleWindowBlur = () => resetScene();
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [resetScene]);

  const handlePointerDown = useCallback((event: any) => {
    if (event.button !== 0) return;
    if (containerRef.current) {
      containerRef.current.setPointerCapture(event.pointerId);
    }
    pointerPosition.current = { x: event.clientX, y: event.clientY };
    controller.current.dragging = true;
    setIsDragging(true);
    requestFrame();
  }, [requestFrame]);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!controller.current.dragging) return;
    const deltaX = event.clientX - pointerPosition.current.x;
    const deltaY = event.clientY - pointerPosition.current.y;
    pointerPosition.current = { x: event.clientX, y: event.clientY };
    controller.current.targetYaw = clamp(controller.current.targetYaw + deltaX * 0.0042, -0.75, 0.75);
    controller.current.targetPitch = clamp(controller.current.targetPitch + deltaY * 0.0036, -0.45, 0.45);
    requestFrame();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keyDelta = 0.055;
    if (event.key === 'Escape') {
      resetScene();
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'ArrowLeft') controller.current.targetYaw = clamp(controller.current.targetYaw - keyDelta, -0.75, 0.75);
    if (event.key === 'ArrowRight') controller.current.targetYaw = clamp(controller.current.targetYaw + keyDelta, -0.75, 0.75);
    if (event.key === 'ArrowUp') controller.current.targetPitch = clamp(controller.current.targetPitch - keyDelta, -0.45, 0.45);
    if (event.key === 'ArrowDown') controller.current.targetPitch = clamp(controller.current.targetPitch + keyDelta, -0.45, 0.45);
    requestFrame();
  };

  return (
    <div
      ref={containerRef}
      className={isDragging ? 'home-scene3d home-scene3d--dragging' : 'home-scene3d'}
      role="img"
      aria-label="可拖动旋转的三体黑暗森林实体桌游盒三维场景"
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={resetScene}
      onPointerCancel={resetScene}
      onLostPointerCapture={resetScene}
      onBlur={resetScene}
      onKeyDown={handleKeyDown}
    >
      <HomeSceneCanvas controller={controller} reduceMotion={reduceMotion} />
    </div>
  );
};
