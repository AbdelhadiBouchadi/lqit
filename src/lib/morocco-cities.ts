// the allow-list for «Zone desservie» and the ICP radius centres: keys are stored, labels come from fr.json.
// `aliases` are the spellings Overture's locality comes in (mostly Arabic), checked against the imported places
export const MOROCCO_CITIES = [
  { key: "casablanca", labelKey: "cities.casablanca", lat: 33.5731, lon: -7.5898, aliases: ["الدار البيضاء", "Casablanca", "Casa", "Dar el Beida"] },
  { key: "rabat", labelKey: "cities.rabat", lat: 34.0209, lon: -6.8416, aliases: ["الرباط", "Rabat"] },
  { key: "sale", labelKey: "cities.sale", lat: 34.0531, lon: -6.7985, aliases: ["سلا", "Salé", "Sale", "Sla"] },
  { key: "mohammedia", labelKey: "cities.mohammedia", lat: 33.6866, lon: -7.3829, aliases: ["المحمدية", "Mohammedia", "Mohammédia"] },
  { key: "tanger", labelKey: "cities.tanger", lat: 35.7595, lon: -5.834, aliases: ["طنجة", "Tanger", "Tangier", "Tangiers", "Tanja"] },
  { key: "marrakech", labelKey: "cities.marrakech", lat: 31.6295, lon: -7.9811, aliases: ["مراكش", "Marrakech", "Marrakesh", "Marrakch"] },
  { key: "fes", labelKey: "cities.fes", lat: 34.0181, lon: -5.0078, aliases: ["فاس", "Fès", "Fes", "Fez"] },
  { key: "agadir", labelKey: "cities.agadir", lat: 30.4278, lon: -9.5981, aliases: ["أكادير", "Agadir"] },
  { key: "meknes", labelKey: "cities.meknes", lat: 33.8935, lon: -5.5473, aliases: ["مكناس", "Meknès", "Meknes", "Miknas"] },
  { key: "kenitra", labelKey: "cities.kenitra", lat: 34.261, lon: -6.5802, aliases: ["القنيطرة", "Kénitra", "Kenitra"] },
  { key: "tetouan", labelKey: "cities.tetouan", lat: 35.5785, lon: -5.3684, aliases: ["تطوان", "Tétouan", "Tetouan", "Tetuan"] },
  { key: "oujda", labelKey: "cities.oujda", lat: 34.6814, lon: -1.9086, aliases: ["وجدة", "Oujda"] },
  { key: "el-jadida", labelKey: "cities.elJadida", lat: 33.2316, lon: -8.5007, aliases: ["الجديدة", "El Jadida", "Jadida", "Mazagan"] },
] as const;

export type MoroccoCity = (typeof MOROCCO_CITIES)[number];
export type CityKey = MoroccoCity["key"];
export type CityLabelKey = MoroccoCity["labelKey"];

export const CITY_KEYS = MOROCCO_CITIES.map((city) => city.key) as [CityKey, ...CityKey[]];

const CITY_BY_KEY = new Map<string, MoroccoCity>(MOROCCO_CITIES.map((city) => [city.key, city]));

export const getCity = (key: string): MoroccoCity | undefined => CITY_BY_KEY.get(key);

// towns Overture names in Arabic that aren't one of the 13 cities; place names, so they stay in French as written
export const LOCALITY_FR: Record<string, string> = {
  "تمارة": "Témara",
  "الناضور": "Nador",
  "آسفي": "Safi",
  "بني ملال": "Béni Mellal",
  "الصويرة": "Essaouira",
  "خريبكة": "Khouribga",
  "سطات": "Settat",
  "ورزازات": "Ouarzazate",
  "برشيد": "Berrechid",
  "إنزكان": "Inezgane",
  "الدشيرة الجهادية": "Dcheira El Jihadia",
  "الحسيمة": "Al Hoceïma",
  "بركان": "Berkane",
  "شفشاون": "Chefchaouen",
  "بوسكورة": "Bouskoura",
  "آيت ملول": "Aït Melloul",
  "العرائش": "Larache",
  "تازة": "Taza",
  "كلميم": "Guelmim",
  "تيزنيت": "Tiznit",
  "دار بوعزة": "Dar Bouazza",
  "الراشدية": "Errachidia",
  "أورير": "Aourir",
  "تارودانت": "Taroudant",
  "المضيق": "M’diq",
  "بوزنيقة": "Bouznika",
  "بوخالف": "Boukhalef",
  "فنيدق": "Fnideq",
  "الخميسات": "Khémisset",
  "النواصر": "Nouaceur",
  "أولاد تايمة": "Ouled Teïma",
  "الدروة": "Deroua",
  "القصر الكبير": "Ksar El Kébir",
  "خنيفرة": "Khénifra",
  "بن جرير": "Benguérir",
  "أزرو": "Azrou",
  "تاغازوت": "Taghazout",
  "بنسليمان": "Benslimane",
  "السعيدية": "Saïdia",
  "قلعة السراغنة": "El Kelâa des Sraghna",
  "إفران": "Ifrane",
  "هرهورة": "Harhoura",
  "الصخيرات": "Skhirat",
  "طانطان": "Tan-Tan",
  "الفقيه بن صالح": "Fquih Ben Salah",
  "زاكورة": "Zagora",
  "سيدي سليمان": "Sidi Slimane",
  "صفرو": "Sefrou",
  "واد زم": "Oued Zem",
  "تيفلت": "Tiflet",
  "بيوكرة": "Biougra",
  "تيط مليل": "Tit Mellil",
  "عين حرودة": "Aïn Harrouda",
  "ويسلان": "Ouislane",
  "الحاجب": "El Hajeb",
  "أزمور": "Azemmour",
  "عين العودة": "Aïn El Aouda",
  "عين عتيق": "Aïn Attig",
  "عين تاوجدات": "Aïn Taoujdate",
  "مديونة": "Médiouna",
  "المنصورية": "El Mansouria",
  "الدراركة": "Drarga",
  "ايت اورير": "Aït Ourir",
  "تامري": "Tamri",
  "سيدي بيبي": "Sidi Bibi",
  "إموزار كندر": "Imouzzer Kandar",
  "سيدي علال البحراوي": "Sidi Allal El Bahraoui",
  "بني يخلف": "Bni Yakhlef",
  "لالة تاكركوست": "Lalla Takerkoust",
  "واد لاو": "Oued Laou",
  "القصر الصغير": "Ksar Sghir",
};

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const NON_LATIN_SCRIPT = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿ⴰ-⵿]/;

// lower case, no Latin accents, no Arabic diacritics or tatweel, one alef, the punctuation that varies
export const normalizeLocality = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[’'`\-_.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const CITY_BY_ALIAS = new Map<string, MoroccoCity>(
  MOROCCO_CITIES.flatMap((city) => city.aliases.map((alias) => [normalizeLocality(alias), city] as const)),
);
const TOWN_BY_ALIAS = new Map<string, string>(Object.entries(LOCALITY_FR).map(([arabic, french]) => [normalizeLocality(arabic), french]));

// "Dar Bouazza ⴷⴰⵕ ⴱⵓⵄⵣⵣⴰ دار بوعزة": Overture sometimes stacks Latin, Tifinagh and Arabic in one value
const latinPart = (value: string) =>
  value
    .split(/\s+/)
    .filter((word) => !NON_LATIN_SCRIPT.test(word))
    .join(" ")
    .trim();
const arabicPart = (value: string) =>
  value
    .split(/\s+/)
    .filter((word) => ARABIC.test(word))
    .join(" ")
    .trim();

export type PlaceLabel = { kind: "city"; labelKey: CityLabelKey } | { kind: "text"; text: string } | null;

const lookup = (value: string): PlaceLabel => {
  const normalized = normalizeLocality(value);
  if (!normalized) return null;
  const city = CITY_BY_ALIAS.get(normalized);
  if (city) return { kind: "city", labelKey: city.labelKey };
  const town = TOWN_BY_ALIAS.get(normalized);
  return town ? { kind: "text", text: town } : null;
};

const fromText = (value: string | null): PlaceLabel => {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const latin = latinPart(trimmed);
  const found = lookup(trimmed) ?? (latin ? lookup(latin) : null) ?? lookup(arabicPart(trimmed));
  if (found) return found;
  return latin ? { kind: "text", text: latin } : null;
};

// where a lead is, for the French UI: never Arabic or Tifinagh script; the stored locality stays Overture's own copy
export const placeLabel = ({ neighbourhood, locality, cityKey }: { neighbourhood: string | null; locality: string | null; cityKey: string | null }): PlaceLabel => {
  const fromSite = neighbourhood?.trim() && !NON_LATIN_SCRIPT.test(neighbourhood) ? { kind: "text" as const, text: neighbourhood.trim() } : null;
  if (fromSite) return fromSite;
  const fromLocality = fromText(locality);
  if (fromLocality) return fromLocality;
  const city = cityKey ? getCity(cityKey) : undefined;
  return city ? { kind: "city", labelKey: city.labelKey } : null;
};
