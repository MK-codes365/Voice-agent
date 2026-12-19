"use client";

import { useFrame } from "@react-three/fiber";
import { button, useControls } from "leva";
import { FC, useCallback, useEffect, useRef, useState } from "react";

import * as THREE from "three";
import { facialExpressions } from "@/constants/facial-expressions";
import {
  morphTargets,
  MorphTarget,
  visemeMorphTargets,
} from "@/constants/morph-targets";
import { useSpeech } from "@/providers/speech-provider";
import { AvatarProps } from "./avatar-common";
import { useAvatarModel } from "./use-avatar-model";
import { useAvatarAnimations } from "./use-avatar-animations";
import { isSkinnedMesh } from "@/utils/is-skinned-mesh";
import { SkinnedMesh } from "three";

// Envelope slopes in seconds: wav2vec2 CTC emits short ~20ms spikes, so
// enforce a minimum visible hold plus smooth attack/release tails.
const VISEME_ATTACK = 0.065;
const VISEME_RELEASE = 0.14;
const MIN_CUE_DURATION = 0.09;

const visemeSet = new Set<string>(visemeMorphTargets);
const speechOverrideTargets = new Set<string>([
  "jawOpen",
  "mouthOpen",
  "mouthPressLeft",
  "mouthPressRight",
]);

const smoothstep = (x: number) => x * x * (3 - 2 * x);

const visemeEnvelope = (time: number, start: number, end: number) => {
  const effectiveEnd = Math.max(end, start + MIN_CUE_DURATION);
  if (time < start - VISEME_ATTACK || time > effectiveEnd + VISEME_RELEASE) {
    return 0;
  }
  if (time < start) {
    return smoothstep((time - (start - VISEME_ATTACK)) / VISEME_ATTACK);
  }
  if (time <= effectiveEnd) {
    return 1;
  }
  return smoothstep(1 - (time - effectiveEnd) / VISEME_RELEASE);
};

export const Avatar: FC<AvatarProps> = (props) => {
  const { nodes, materials, scene } = useAvatarModel();
  const { animations, group, actions } = useAvatarAnimations();
  const {
    phonemes,
    facialExpression,
    animation,
    isSpeaking,
    getCurrentTime,
    getAudioLevel,
  } = useSpeech();
  const [setupMode, setSetupMode] = useState(false);
  const [blink, setBlink] = useState(false);
  const skinnedMeshesRef = useRef<SkinnedMesh[]>([]);

  useEffect(() => {
    const skinnedMeshes: SkinnedMesh[] = [];
    scene.traverse((child) => {
      if (isSkinnedMesh(child) && child.morphTargetDictionary) {
        skinnedMeshes.push(child);
      }
    });
    skinnedMeshesRef.current = skinnedMeshes;
  }, [scene]);

  useEffect(() => {
    if (!actions[animation]) {
      return;
    }

    actions[animation].reset().fadeIn(0.5).play();

    return () => {
      if (actions[animation]) {
        actions[animation].fadeOut(0.5);
      }
    };
  }, [actions, animation]);

  const lerpMorphTarget = useCallback(
    (target: MorphTarget, value: number, speed = 0.1) => {
      for (const mesh of skinnedMeshesRef.current) {
        if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) {
          continue;
        }

        const index = mesh.morphTargetDictionary[target];
        if (index === undefined) {
          continue;
        }

        const current = mesh.morphTargetInfluences[index];
        // eslint-disable-next-line react-hooks/immutability -- three.js morph influences are imperatively mutated by design
        mesh.morphTargetInfluences[index] = THREE.MathUtils.lerp(
          current,
          value,
          speed
        );
      }
    },
    []
  );

  useFrame(() => {
    lerpMorphTarget("eyeBlinkLeft", blink ? 1 : 0, 0.5);
    lerpMorphTarget("eyeBlinkRight", blink ? 1 : 0, 0.5);

    if (setupMode) {
      return;
    }

    const audioLevel = isSpeaking ? getAudioLevel() : 0;

    morphTargets.forEach((target) => {
      const mapping = facialExpressions[facialExpression];

      // Eyes blink and speech-driven visemes/jaw are controlled separately so
      // expression lerping never fights mouth articulation.
      if (
        target === "eyeBlinkLeft" ||
        target === "eyeBlinkRight" ||
        visemeSet.has(target) ||
        (isSpeaking && speechOverrideTargets.has(target))
      ) {
        return;
      }

      const facialExpressionValue = mapping[target];
      lerpMorphTarget(target, facialExpressionValue ?? 0, 0.14);
    });

    // Coarticulated viseme blending + real-time audio-amplitude jaw motion
    // so Daniel's mouth reads clearly even on short CTC spikes.
    const visemeWeights: Partial<Record<MorphTarget, number>> = {};
    if (phonemes && isSpeaking) {
      const time = getCurrentTime();
      for (const cue of phonemes.mouthCues) {
        if (cue.start - VISEME_ATTACK > time) {
          break;
        }
        const weight = visemeEnvelope(time, cue.start, cue.end);
        if (weight <= 0) {
          continue;
        }
        const target = cue.value as MorphTarget;
        visemeWeights[target] = Math.min(
          1,
          Math.max(visemeWeights[target] ?? 0, weight * 1.15),
        );
      }

      // Bilabial closure (p/b/m) suppresses competing open shapes.
      const closure = visemeWeights.viseme_PP ?? 0;
      if (closure > 0) {
        for (const key of Object.keys(visemeWeights) as MorphTarget[]) {
          if (key !== "viseme_PP") {
            visemeWeights[key] = (visemeWeights[key] ?? 0) * (1 - closure);
          }
        }
      }

      // Release lip press while talking so smiles never clamp the mouth shut.
      lerpMorphTarget("mouthPressLeft", 0, 0.5);
      lerpMorphTarget("mouthPressRight", 0, 0.5);

      const opennessFactor = 1 - closure * 0.9;
      const cueOpenBoost =
        (visemeWeights.viseme_aa ?? 0) * 0.45 +
        (visemeWeights.viseme_O ?? 0) * 0.35 +
        (visemeWeights.viseme_E ?? 0) * 0.28 +
        (visemeWeights.viseme_U ?? 0) * 0.22;
      const jawTarget = Math.min(
        0.72,
        Math.max(audioLevel * 0.58, cueOpenBoost) * opennessFactor,
      );
      const mouthOpenTarget = Math.min(
        0.68,
        Math.max(audioLevel * 0.5, cueOpenBoost * 0.85) * opennessFactor,
      );
      lerpMorphTarget("jawOpen", jawTarget, 0.55);
      lerpMorphTarget("mouthOpen", mouthOpenTarget, 0.55);
    } else {
      lerpMorphTarget("jawOpen", facialExpressions[facialExpression].jawOpen ?? 0, 0.2);
      lerpMorphTarget(
        "mouthOpen",
        facialExpressions[facialExpression].mouthOpen ?? 0,
        0.2,
      );
    }

    for (const target of visemeMorphTargets) {
      lerpMorphTarget(target, visemeWeights[target] ?? 0, 0.65);
    }
  });

  useControls("FacialExpressions", {
    animation: {
      value: animation,
      options: animations.map((a) => a.name),
    },
    facialExpression: {
      options: Object.keys(facialExpressions),
    },
    setupMode: button(() => {
      setSetupMode(!setupMode);
    }),
  });

  useControls("Morph Targets", () =>
    setupMode
      ? Object.assign(
          {},
          ...morphTargets.map((key) => ({
            [key]: {
              label: key,
              value: 0,
              min: 0,
              max: 1,
              onChange: (val: number) => {
                lerpMorphTarget(key, val, 0.1);
              },
            },
          }))
        )
      : {}
  );

  useEffect(() => {
    let blinkTimeout: NodeJS.Timeout;
    const nextBlink = () => {
      blinkTimeout = setTimeout(
        () => {
          setBlink(true);
          setTimeout(() => {
            setBlink(false);
            nextBlink();
          }, 200);
        },
        THREE.MathUtils.randInt(1000, 5000)
      );
    };
    nextBlink();
    return () => clearTimeout(blinkTimeout);
  }, []);

  return (
    <group {...props} dispose={null} ref={group} position={[0, -0.5, 0]}>
      <primitive object={nodes.Hips} />
      <skinnedMesh
        name="EyeLeft"
        geometry={nodes.EyeLeft.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeLeft.skeleton}
        morphTargetDictionary={nodes.EyeLeft.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeLeft.morphTargetInfluences}
      />
      <skinnedMesh
        name="EyeRight"
        geometry={nodes.EyeRight.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeRight.skeleton}
        morphTargetDictionary={nodes.EyeRight.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeRight.morphTargetInfluences}
      />
      <skinnedMesh
        name="Wolf3D_Head"
        geometry={nodes.Wolf3D_Head.geometry}
        material={materials.Wolf3D_Skin}
        skeleton={nodes.Wolf3D_Head.skeleton}
        morphTargetDictionary={nodes.Wolf3D_Head.morphTargetDictionary}
        morphTargetInfluences={nodes.Wolf3D_Head.morphTargetInfluences}
      />
      <skinnedMesh
        name="Wolf3D_Teeth"
        geometry={nodes.Wolf3D_Teeth.geometry}
        material={materials.Wolf3D_Teeth}
        skeleton={nodes.Wolf3D_Teeth.skeleton}
        morphTargetDictionary={nodes.Wolf3D_Teeth.morphTargetDictionary}
        morphTargetInfluences={nodes.Wolf3D_Teeth.morphTargetInfluences}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Glasses.geometry}
        material={materials.Wolf3D_Glasses}
        skeleton={nodes.Wolf3D_Glasses.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Headwear.geometry}
        material={materials.Wolf3D_Headwear}
        skeleton={nodes.Wolf3D_Headwear.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Body.geometry}
        material={materials.Wolf3D_Body}
        skeleton={nodes.Wolf3D_Body.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Bottom.geometry}
        material={materials.Wolf3D_Outfit_Bottom}
        skeleton={nodes.Wolf3D_Outfit_Bottom.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Footwear.geometry}
        material={materials.Wolf3D_Outfit_Footwear}
        skeleton={nodes.Wolf3D_Outfit_Footwear.skeleton}
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Outfit_Top.geometry}
        material={materials.Wolf3D_Outfit_Top}
        skeleton={nodes.Wolf3D_Outfit_Top.skeleton}
      />
    </group>
  );
};
