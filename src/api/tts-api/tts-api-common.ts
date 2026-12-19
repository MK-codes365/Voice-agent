import { FacialExpression } from "@/constants/facial-expressions";
import { AvatarAnimationType } from "@/components/avatar/avatar-common";

export type TTSApiResponse = {
  text: string;
  facialExpression: FacialExpression;
  animation: AvatarAnimationType;
  audioBase64: string;
};

export type TTSApiRequest = {
  message: string;
};
