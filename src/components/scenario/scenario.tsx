"use client";

import { CameraControls, Environment } from "@react-three/drei";
import { useEffect, useRef } from "react";
import CameraControlsImpl from "camera-controls";
import { Avatar } from "@/components/avatar";

export const Scenario = () => {
  const cameraControls = useRef<CameraControlsImpl | null>(null);

  useEffect(() => {
    if (cameraControls.current) {
      // Straight-on close framing so Daniel's eyes, brows, and mouth articulation
      // remain clearly readable even during subtle head-down animations.
      cameraControls.current.setLookAt(0, 1.44, 2.35, 0, 1.38, 0, true);
    }
  }, []);

  return (
    <>
      <CameraControls
        ref={cameraControls}
        minDistance={1.9}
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
