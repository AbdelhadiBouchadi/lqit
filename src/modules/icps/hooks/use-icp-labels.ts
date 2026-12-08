"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useMemo } from "react";

import { type CityKey, getCity, MOROCCO_CITIES } from "@/lib/morocco-cities";

import { ICP_SECTORS, type SectorKey, type SignalKey, TARGET_SIZE_LABEL_KEYS, type TargetSize } from "../constants";
import { formatTag, getSector, getSignal } from "../lib/describe-icp-query";

// stored keys to French labels, for the list, the cards and the form
export const useIcpLabels = () => {
  const t = useTranslations();
  const format = useFormatter();

  const sector = useCallback((key: SectorKey) => {
    const found = getSector(key);
    return found ? t(found.labelKey) : key;
  }, [t]);

  const signal = useCallback((key: SignalKey) => {
    const found = getSignal(key);
    return found ? t(found.labelKey) : key;
  }, [t]);

  const signalChip = useCallback((key: SignalKey) => {
    const found = getSignal(key);
    if (!found) return key;
    return t("chipLabelKey" in found ? found.chipLabelKey : found.labelKey);
  }, [t]);

  const city = useCallback((key: CityKey) => {
    const found = getCity(key);
    return found ? t(found.labelKey) : key;
  }, [t]);

  const cities = useCallback((keys: readonly CityKey[]) => format.list(keys.map(city), "and"), [format, city]);

  const zone = useCallback(
    (keys: readonly CityKey[], radiusKm: number) => t("icps.zone", { cities: cities(keys), radius: radiusKm }),
    [t, cities],
  );

  const targetSize = useCallback((key: TargetSize) => t(TARGET_SIZE_LABEL_KEYS[key]), [t]);

  const sectorOptions = useMemo(
    () =>
      ICP_SECTORS.map((item) => ({
        value: item.key,
        label: t(item.labelKey),
        hint: item.tags.map(formatTag).join(" | "),
      })),
    [t],
  );

  const cityOptions = useMemo(
    () => MOROCCO_CITIES.map((item) => ({ value: item.key, label: t(item.labelKey) })),
    [t],
  );

  return { sector, signal, signalChip, city, cities, zone, targetSize, sectorOptions, cityOptions };
};
