// the allow-list for «Zone desservie» and the ICP radius centres: keys are stored, labels come from fr.json
export const MOROCCO_CITIES = [
  { key: "casablanca", labelKey: "cities.casablanca", lat: 33.5731, lon: -7.5898 },
  { key: "rabat", labelKey: "cities.rabat", lat: 34.0209, lon: -6.8416 },
  { key: "sale", labelKey: "cities.sale", lat: 34.0531, lon: -6.7985 },
  { key: "mohammedia", labelKey: "cities.mohammedia", lat: 33.6866, lon: -7.3829 },
  { key: "tanger", labelKey: "cities.tanger", lat: 35.7595, lon: -5.834 },
  { key: "marrakech", labelKey: "cities.marrakech", lat: 31.6295, lon: -7.9811 },
  { key: "fes", labelKey: "cities.fes", lat: 34.0181, lon: -5.0078 },
  { key: "agadir", labelKey: "cities.agadir", lat: 30.4278, lon: -9.5981 },
  { key: "meknes", labelKey: "cities.meknes", lat: 33.8935, lon: -5.5473 },
  { key: "kenitra", labelKey: "cities.kenitra", lat: 34.261, lon: -6.5802 },
  { key: "tetouan", labelKey: "cities.tetouan", lat: 35.5785, lon: -5.3684 },
  { key: "oujda", labelKey: "cities.oujda", lat: 34.6814, lon: -1.9086 },
  { key: "el-jadida", labelKey: "cities.elJadida", lat: 33.2316, lon: -8.5007 },
] as const;

export type MoroccoCity = (typeof MOROCCO_CITIES)[number];
export type CityKey = MoroccoCity["key"];

export const CITY_KEYS = MOROCCO_CITIES.map((city) => city.key) as [CityKey, ...CityKey[]];

const CITY_BY_KEY = new Map<string, MoroccoCity>(MOROCCO_CITIES.map((city) => [city.key, city]));

export const getCity = (key: string): MoroccoCity | undefined => CITY_BY_KEY.get(key);
