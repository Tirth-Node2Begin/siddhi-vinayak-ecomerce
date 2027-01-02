const zone = { timeZone: "Asia/Kolkata" } as const;
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", ...zone });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", ...zone });

/** Only for what the API answered: Node and browsers can word dates differently, so a date in a built page breaks hydration. */
export const onDay = (iso: string) => day.format(new Date(iso));
export const atTime = (iso: string) => time.format(new Date(iso));
