import type { Formats } from "next-intl";

/** Named formats. Components call `format.dateTime(date, "short")`, never `toLocaleString()`. */
export const formats = {
  dateTime: {
    short: { day: "numeric", month: "short", year: "numeric" }, // 2 déc. 2026
    withTime: { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, // 2 déc., 14:05
    dayMonth: { day: "numeric", month: "short" }, // 28 nov.
    time: { hour: "2-digit", minute: "2-digit" }, // 17:42
  },
  list: {
    and: { type: "conjunction" }, // Rabat et Salé
    or: { type: "disjunction" }, // amenity=cafe ou amenity=fast_food
  },
  number: {
    integer: { maximumFractionDigits: 0 },
    percent: { style: "percent", maximumFractionDigits: 0 },
  },
} satisfies Formats;
