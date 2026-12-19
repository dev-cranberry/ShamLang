import * as THREE from 'three';
import { ShaderGradientCanvas, ShaderGradient } from '@shadergradient/react';

// @shadergradient/react@2.4.20 targets Three ~0.169; Three >=0.170 removed cube_uv_reflection_fragment.
if (THREE.ShaderChunk.cube_uv_reflection_fragment === undefined) {
  THREE.ShaderChunk.cube_uv_reflection_fragment = '';
}

export function ShaderWallpaper() {
  return (
    <div
      className="interactive-dots-backdrop shader-wallpaper-layer"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        opacity: 0.45,
      }}
    >
      <ShaderGradientCanvas
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
        }}
        lazyLoad={undefined}
        fov={undefined}
        pixelDensity={1}
        pointerEvents="none"
      >
        <ShaderGradient
          animate="on"
          type="sphere"
          wireframe={false}
          shader="defaults"
          uTime={0}
          uSpeed={0.3}
          uStrength={0.3}
          uDensity={0.8}
          uFrequency={5.5}
          uAmplitude={3.2}
          positionX={-0.1}
          positionY={0}
          positionZ={0}
          rotationX={0}
          rotationY={130}
          rotationZ={70}
          color1="#161423"
          color2="#483d57"
          color3="#a082ff"
          reflection={0.2}
          cAzimuthAngle={270}
          cPolarAngle={180}
          cDistance={0.5}
          cameraZoom={15.1}
          lightType="env"
          brightness={0.35}
          envPreset="city"
          grain="on"
          toggleAxis={false}
          zoomOut={false}
          hoverState=""
          enableTransition={false}
        />
      </ShaderGradientCanvas>
    </div>
  );
}
