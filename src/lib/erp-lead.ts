import type { CityKey } from "@/lib/city-context";

const ERP_LEAD_URL = "https://dev.erp.nlskz.com/api/v1/ext/public/lead";

/**
 * Приблизительные координаты центра города.
 * TODO(ПМ/бизнес/бэк): уточнить точные координаты офисов/зон обслуживания —
 * сейчас это geo-центры городов, а не адреса офисов NLS.
 */
const CITY_COORDS: Record<CityKey, { lat: string; lon: string }> = {
  Almaty: { lat: "43.2389", lon: "76.8897" },
  Astana: { lat: "51.1694", lon: "71.4491" },
  Shymkent: { lat: "42.3417", lon: "69.5901" },
  // Гео-центр Казахстана — используется, когда точный город не выбран
  Other: { lat: "48.0196", lon: "66.9237" },
};

const NAME_KEYS = ["фио", "имя", "аты"];
const ADDRESS_KEYS = ["адрес", "address"];
const EMAIL_KEYS = ["email", "почта"];
const PHONE_KEYS = ["телефон", "phone"];
const SKIP_KEYS = [...NAME_KEYS, ...ADDRESS_KEYS, ...EMAIL_KEYS, ...PHONE_KEYS, "город"];

function findFieldValue(fields: Record<string, string>, needles: string[]): string {
  for (const [k, v] of Object.entries(fields)) {
    const lk = k.toLowerCase();
    if (needles.some((n) => lk.includes(n))) return v;
  }
  return "";
}

function normalizeErpPhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("8")) digits = "7" + digits.slice(1);
  return digits;
}

export interface SendErpLeadDirectOptions {
  /** Уже собранные и очищенные поля формы (ключ — подпись на языке формы) */
  fields: Record<string, string>;
  phone: string;
  cityKey: CityKey;
  pageTitle?: string;
  pageUrl?: string;
}

/**
 * Прямая отправка заявки на публичный ERP-эндпоинт (multipart/form-data, без токена).
 * Дублирующий канал к handler.php→ERP(JSON): fire-and-forget, ошибки только логируются
 * и не влияют на UX формы — вызывающий код не должен await'ить результат в критичном пути.
 */
export async function sendErpLeadDirect({
  fields,
  phone,
  cityKey,
  pageTitle,
  pageUrl,
}: SendErpLeadDirectOptions): Promise<void> {
  const name = findFieldValue(fields, NAME_KEYS) || "Без имени";
  const address = findFieldValue(fields, ADDRESS_KEYS);
  const email = findFieldValue(fields, EMAIL_KEYS);

  const commentParts: string[] = [];
  if (pageTitle || pageUrl) {
    commentParts.push(`Страница: ${[pageTitle, pageUrl].filter(Boolean).join(" ")}`);
  }
  for (const [k, v] of Object.entries(fields)) {
    const lk = k.toLowerCase();
    if (SKIP_KEYS.some((sk) => lk.includes(sk))) continue;
    if (!v) continue;
    commentParts.push(`${k}: ${v}`);
  }
  const comment = commentParts.join(" | ").slice(0, 4000);

  const { lat, lon } = CITY_COORDS[cityKey] ?? CITY_COORDS.Other;

  const fd = new FormData();
  fd.set("name", name);
  fd.set("address", address);
  fd.set("latitude", lat);
  fd.set("longitude", lon);
  fd.set("phone", normalizeErpPhone(phone));
  fd.set("email", email);
  fd.set("comment", comment);

  await fetch(ERP_LEAD_URL, { method: "POST", body: fd });
}
