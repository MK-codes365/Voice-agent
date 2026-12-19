import { fetcher } from "@/hooks/use-query";
import { DecartTokenApiResponse } from "./decart-token-api-common";

export const getDecartToken = () =>
  fetcher<DecartTokenApiResponse>("/api/decart-token");
