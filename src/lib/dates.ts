/** Datas no fuso do atleta (padrão: America/Sao_Paulo; troque com ATHLETE_TZ). */
export const athleteTz = () => process.env.ATHLETE_TZ || process.env.NEXT_PUBLIC_ATHLETE_TZ || "America/Sao_Paulo";

/** YYYY-MM-DD no fuso do atleta. */
export function localDate(d: Date = new Date(), tz = athleteTz()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Soma dias a uma data YYYY-MM-DD (aritmética de calendário, sem fuso). */
export function addDays(date: string, n: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export const weekday = (date: string) => new Date(date + "T12:00:00Z").getUTCDay();

/** Segunda-feira da semana de `date`. */
export function mondayOf(date: string): string {
  const wd = weekday(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export const WEEKDAY_PT = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
