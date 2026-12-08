"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { useTRPC } from "@/trpc/client";

// reads the getOne the page prefetched; a missing profile keeps a generic label
export const IcpNameCrumb = ({ icpId }: { icpId: string }) => {
  const t = useTranslations("icps.detail");
  const trpc = useTRPC();
  const { data } = useQuery(trpc.icps.getOne.queryOptions({ id: icpId }));
  if (data === undefined) return null;
  return <>{data?.name ?? t("notFoundTitle")}</>;
};
