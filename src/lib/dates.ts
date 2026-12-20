const TIME_ZONE = "Australia/Melbourne";

const date = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE });
const dateTime = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE });

export const formatDate = (iso: string | null) => (iso ? date.format(new Date(iso)) : "");
export const formatDateTime = (iso: string | null) => (iso ? dateTime.format(new Date(iso)) : "");
