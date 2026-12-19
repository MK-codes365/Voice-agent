import { MorphTarget } from "@/constants/morph-targets";

export type FacialExpressionValues = {
  [key in MorphTarget]: number;
};

export type FacialExpression =
  | "default"
  | "smile"
  | "funnyFace"
  | "sad"
  | "surprised"
  | "angry"
  | "crazy"
  | "skeptical"
  | "impressed"
  | "thinking"
  | "concerned";

export const facialExpressions: Record<
  FacialExpression,
  Partial<FacialExpressionValues>
> = {
  default: {},
  smile: {
    browInnerUp: 0.17,
    eyeSquintLeft: 0.4,
    eyeSquintRight: 0.44,
    noseSneerLeft: 0.1700000727403593,
    noseSneerRight: 0.14000002836874015,
    mouthPressLeft: 0.61,
    mouthPressRight: 0.41000000000000003,
  },
  skeptical: {
    browDownLeft: 0.55,
    browOuterUpRight: 0.45,
    browInnerUp: 0.12,
    eyeSquintLeft: 0.35,
    eyeSquintRight: 0.18,
    mouthFrownLeft: 0.22,
    mouthPressRight: 0.4,
    mouthShrugLower: 0.18,
    noseSneerLeft: 0.15,
  },
  impressed: {
    browInnerUp: 0.24,
    browOuterUpLeft: 0.18,
    browOuterUpRight: 0.18,
    eyeSquintLeft: 0.22,
    eyeSquintRight: 0.22,
    mouthSmileLeft: 0.42,
    mouthSmileRight: 0.42,
    mouthDimpleLeft: 0.18,
    mouthDimpleRight: 0.18,
  },
  thinking: {
    browDownLeft: 0.22,
    browDownRight: 0.15,
    browInnerUp: 0.28,
    eyeLookUpLeft: 0.28,
    eyeLookUpRight: 0.28,
    eyeSquintLeft: 0.15,
    eyeSquintRight: 0.15,
    mouthPucker: 0.22,
    mouthPressLeft: 0.2,
  },
  concerned: {
    browInnerUp: 0.6,
    browDownLeft: 0.22,
    browDownRight: 0.22,
    eyeSquintLeft: 0.25,
    eyeSquintRight: 0.25,
    mouthFrownLeft: 0.35,
    mouthFrownRight: 0.35,
    mouthShrugLower: 0.2,
  },
  funnyFace: {
    jawLeft: 0.63,
    mouthPucker: 0.53,
    noseSneerLeft: 1,
    noseSneerRight: 0.39,
    mouthLeft: 1,
    eyeLookUpLeft: 1,
    eyeLookUpRight: 1,
    cheekPuff: 0.9999924982764238,
    mouthDimpleLeft: 0.414743888682652,
    mouthRollLower: 0.32,
    mouthSmileLeft: 0.35499733688813034,
    mouthSmileRight: 0.35499733688813034,
  },
  sad: {
    mouthFrownLeft: 1,
    mouthFrownRight: 1,
    mouthShrugLower: 0.78341,
    browInnerUp: 0.452,
    eyeSquintLeft: 0.72,
    eyeSquintRight: 0.75,
    eyeLookDownLeft: 0.5,
    eyeLookDownRight: 0.5,
    jawForward: 1,
  },
  surprised: {
    eyeWideLeft: 0.5,
    eyeWideRight: 0.5,
    jawOpen: 0,
    mouthFunnel: 0.2,
    browInnerUp: 1,
  },
  angry: {
    browDownLeft: 1,
    browDownRight: 1,
    eyeSquintLeft: 1,
    eyeSquintRight: 1,
    jawForward: 1,
    jawLeft: 1,
    mouthShrugLower: 1,
    noseSneerLeft: 1,
    noseSneerRight: 0.42,
    eyeLookDownLeft: 0.16,
    eyeLookDownRight: 0.16,
    cheekSquintLeft: 1,
    cheekSquintRight: 1,
    mouthClose: 0.23,
    mouthFunnel: 0.63,
    mouthDimpleRight: 1,
  },
  crazy: {
    browInnerUp: 0.9,
    jawForward: 1,
    noseSneerLeft: 0.5700000000000001,
    noseSneerRight: 0.51,
    eyeLookDownLeft: 0.39435766259644545,
    eyeLookUpRight: 0.4039761421719682,
    eyeLookInLeft: 0.9618479575523053,
    eyeLookInRight: 0.9618479575523053,
    jawOpen: 0.9618479575523053,
    mouthDimpleLeft: 0.9618479575523053,
    mouthDimpleRight: 0.9618479575523053,
    mouthStretchLeft: 0.27893590769016857,
    mouthStretchRight: 0.2885543872656917,
    mouthSmileLeft: 0.5578718153803371,
    mouthSmileRight: 0.38473918302092225,
    tongueOut: 0.9618479575523053,
  },
};
