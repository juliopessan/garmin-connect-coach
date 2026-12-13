// Formatos simplificados dos resumos da Health/Activity API.
export interface DailySummary {
  /** Origem: ausente = Garmin; "apple-health"; "phone-gps". */
  source?: string;
  calendarDate: string; // YYYY-MM-DD
  steps: number;
  restingHeartRateInBeatsPerMinute?: number;
  averageStressLevel?: number;
  bodyBatteryChargedValue?: number;
  bodyBatteryDrainedValue?: number;
  bodyBatteryHighestValue?: number;
  bodyBatteryLowestValue?: number;
  activeKilocalories?: number;
}

export interface SleepSummary {
  /** Origem: ausente = Garmin; "apple-health"; "phone-gps". */
  source?: string;
  calendarDate: string;
  durationInSeconds: number;
  deepSleepDurationInSeconds?: number;
  remSleepInSeconds?: number;
  overallSleepScore?: { value: number };
}

export interface HrvSummary {
  /** Origem: ausente = Garmin; "apple-health"; "phone-gps". */
  source?: string;
  calendarDate: string;
  lastNightAvg?: number;
  lastNight5MinHigh?: number;
}

export interface ActivitySummary {
  /** Origem: ausente = Garmin; "apple-health"; "phone-gps". */
  source?: string;
  summaryId: string;
  activityType: string; // RUNNING, CYCLING, ...
  activityName?: string;
  startTimeInSeconds: number;
  durationInSeconds: number;
  distanceInMeters?: number;
  averageHeartRateInBeatsPerMinute?: number;
  maxHeartRateInBeatsPerMinute?: number;
  averageSpeedInMetersPerSecond?: number;
  activeKilocalories?: number;
}

export interface AthleteData {
  source: "garmin" | "demo";
  dailies: DailySummary[];
  sleeps: SleepSummary[];
  hrv: HrvSummary[];
  activities: ActivitySummary[];
}

export type SummaryKind = "dailies" | "sleeps" | "hrv" | "activities";
