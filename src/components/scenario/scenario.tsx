"use client";

import { CameraControls, Environment } from "@react-three/drei";
import { FC, useEffect, useRef } from "react";
import CameraControlsImpl from "camera-controls";
import { Avatar } from "@/components/avatar";

export type CameraPreset = "closeup" | "portrait" | "wide";

type ScenarioProps = {
  cameraPreset?: CameraPreset;
  resetSignal?: number;
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  [number, number, number, number, number, number]
> = {
  closeup: [0, 1.44, 1.98, 0, 1.41, 0],
  portrait: [0, 1.44, 2.35, 0, 1.38, 0],
  wide: [0, 1.5, 3.15, 0, 1.24, 0],
};

export const Scenario: FC<ScenarioProps> = (props) => {
  const { cameraPreset = "portrait", resetSignal = 0 } = props;
  const cameraControls = useRef<CameraControlsImpl | null>(null);

  useEffect(() => {
    if (cameraControls.current) {
      const [px, py, pz, tx, ty, tz] = CAMERA_PRESETS[cameraPreset];
      void cameraControls.current.setLookAt(px, py, pz, tx, ty, tz, true);
    }
  }, [cameraPreset, resetSignal]);

  return (
    <>
      <CameraControls
        ref={cameraControls}
        minDistance={1.6}
        maxDistance={6.0}
        maxPolarAngle={Math.PI / 1.8}
      />
      <ambientLight intensity={0.55} />
      <directionalLight position={[2, 4, 3]} intensity={0.9} castShadow />
      <directionalLight position={[-1, 1.6, 3.2]} intensity={0.65} />
      <Environment preset="city" background blur={0.78} />
      <Avatar />
    </>
  );
};
