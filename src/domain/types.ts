/** Modèle de données ARGENTIKLAB (cahier des charges §12). Durées en secondes, volumes en ml, températures en °C. */
export type Id = string;
export type FilmFormat = '135' | '120';
export type SourceType = 'manufacturer' | 'community' | 'personal' | 'manual';
export type ValidationStatus = 'untested' | 'tested' | 'validated';
export type ChemicalRole = 'developer' | 'stop' | 'fixer' | 'wetting';
/** `singleUse` : bain perdu. `reusable` : réutilisable sous réserve de contrôle. */
export type ReusePolicy = 'singleUse' | 'reusable';

export interface SourceRef {
  code: string;
  label: string;
  url: string;
  edition?: string;
  page?: string;
  verifiedAt: string; // YYYY-MM-DD
}

export interface Film {
  id: Id;
  brand: string;
  name: string;
  nominalIso: number;
  formats: FilmFormat[];
  process: string;
  character: string;
  source?: SourceRef;
  favorite: boolean;
  active: boolean;
}

export interface Chemical {
  id: Id;
  role: ChemicalRole;
  brand: string;
  name: string;
  /** N d'une dilution 1+N */
  dilutionParts: number;
  reuse: ReusePolicy;
  minConcentrateMlPerFilm?: number;
  /** Durée du bain d'arrêt ou de fixation ; absente : durée de la fiche atelier. */
  bathSeconds?: number;
  /** Limites d'un bain réutilisable saisies par l'utilisateur ; absentes : celles connues pour le produit. */
  limits?: BathLimits;
  notes?: string;
  source?: SourceRef;
  /** Révélateur : proposé dans les listes. Arrêt, fixation, mouillant : produit utilisé pour les développements. */
  active: boolean;
}

/** Une limite absente n'est pas contrôlée : l'application le signale, sans en inventer. */
export interface BathLimits {
  warnDays?: number;
  replaceDays?: number;
  /** Fixateur : films 135-36 (ou 120) par litre de bain. */
  filmsPerLitre?: number;
}

export interface AgitationRule {
  inversions: number;
  windowSec: number;
  intervalSec: number;
}

export interface Recipe {
  id: Id;
  version: number;
  filmId: Id;
  formats: FilmFormat[];
  ei: number;
  developerId: Id;
  dilutionParts: number;
  tempC: number;
  method: 'inversion';
  durationSec: number;
  agitation: AgitationRule;
  prewash: boolean;
  sourceType: SourceType;
  source?: SourceRef;
  validation: ValidationStatus;
  /** Formats pour lesquels la recette a déjà été essayée à l'atelier. */
  testedFormats?: FilmFormat[];
  comment?: string;
  parentRecipeId?: Id;
  active: boolean;
}

export interface TankConfiguration {
  id: string;
  label: string;
  format: FilmFormat;
  filmCount: number;
  minVolumeMl: number;
  developerVolumeMl: number;
  bathVolumeMl: number;
}

export interface EquipmentProfile {
  id: Id;
  tankName: string;
  /** Capacité maximale de la cuve ; null si elle n'est pas relevée sur le matériel. */
  capacityMl: number | null;
  configurations: TankConfiguration[];
}

export type BatchStatus = 'active' | 'checkRequired' | 'expired' | 'exhausted' | 'discarded';

export interface ChemicalBatch {
  id: Id;
  chemicalId: Id;
  dilutionParts: number;
  preparedAt: string;
  initialVolumeMl: number;
  availableVolumeMl: number;
  lastUsedAt?: string;
  /** Films déjà passés dans le bidon avant son enregistrement (solde initial documenté). */
  initialFilmCount: number;
  /** Total : solde initial + films passés depuis. */
  filmCount: number;
  /** Temps de clarification mesuré sur le bain neuf (fixateur). */
  freshClearingSec?: number;
  checks: BatchCheck[];
  status: BatchStatus;
  notes?: string;
}

export interface BatchCheck {
  at: string;
  /** `confirmation` : contrôle déclaré avant un cycle ; `color` : bain d'arrêt ; `clearing` : test de clarification. */
  kind: 'confirmation' | 'color' | 'clearing';
  ok: boolean;
  clearingSec?: number;
}

export interface ChemicalUsage {
  id: Id;
  sessionId: Id;
  stepId: string;
  batchId: Id;
  films: number;
  filmEquivalents: number;
  withdrawnMl: number;
  returnedMl: number;
  destination: 'pending' | 'returned' | 'partiallyDiscarded' | 'batchDiscarded';
  reason?: string;
  at: string;
}

export type SessionStatus = 'draft' | 'inProgress' | 'drying' | 'completed' | 'aborted';
export type StepStatus = 'ready' | 'running' | 'elapsed' | 'awaitingDrain' | 'done' | 'interrupted';
export type ExpectedRender = 'softer' | 'reference' | 'contrastier';

/** Développement réalisé hors de l'application : seules les informations déclarées sont conservées. */
export interface ManualDevelopment {
  /** Révélateur du catalogue ; absent pour un autre produit ou s'il n'est pas renseigné. */
  developerId?: Id;
  /** Nom saisi pour un produit hors catalogue. */
  developerName?: string;
  /** N d'une dilution 1+N */
  dilutionParts?: number;
}

export interface DevelopmentSession {
  id: Id;
  status: SessionStatus;
  createdAt: string;
  developedAt?: string;
  /** Présent pour un film saisi après coup. Les consignes ci-dessous sont alors absentes. */
  manual?: ManualDevelopment;
  recipeSnapshot?: Recipe;
  equipmentSnapshot?: EquipmentProfile;
  baseSeconds?: number;
  adjustmentPercent?: number;
  expectedRender?: ExpectedRender;
  targetSeconds?: number;
  /** Instantané du déroulé : une séance garde ses consignes même si les réglages changent ensuite. */
  steps: ProcessStep[];
  prewash: boolean;
  measuredTempC?: number;
  completedAt?: string;
  abortedAt?: string;
  abortReason?: string;
  /** Corrections tracées : les valeurs enregistrées pendant la séance ne sont jamais réécrites. */
  corrections?: Correction[];
}

type GuidedFields =
  'recipeSnapshot' | 'equipmentSnapshot' | 'baseSeconds' | 'adjustmentPercent' | 'expectedRender' | 'targetSeconds';

/** Séance conduite avec l'application : consignes complètes. */
export type GuidedSession = DevelopmentSession & Required<Pick<DevelopmentSession, GuidedFields>>;

export const isGuided = (s: DevelopmentSession): s is GuidedSession => !s.manual && s.recipeSnapshot !== undefined;

export interface Correction {
  at: string;
  field: 'developSec' | 'tempC';
  /** Valeur affichée avant la correction ; absente si elle n'était pas renseignée. */
  from?: number;
  to: number;
  reason: string;
}

export type StepId =
  | 'load' | 'prewash' | 'develop' | 'stop' | 'fix' | 'rinse1' | 'rinse2' | 'rinse3' | 'wetting' | 'drying';

export interface ProcessStep {
  id: StepId;
  /** Numéro affiché, de 1 à 11 (le 11 est l'archivage). */
  number: number;
  title: string;
  /** `timed` : chronométrée ; `manual` : confirmée par l'utilisateur, sans faux chronomètre. */
  mode: 'timed' | 'manual';
  instructions: string;
  durationSec?: number;
  /** Agitation périodique. Absente : agitation douce ou aucune. */
  agitation?: AgitationRule;
  agitationText?: string;
  role?: ChemicalRole;
  chemicalId?: Id;
  product?: string;
  volumeMl?: number;
  concentrateMl?: number;
  waterMl?: number;
  /** Statut textuel du bain, affiché en permanence. */
  bathStatus?: string;
  destination?: string;
  note?: string;
  confirmLabel?: string;
}

export interface FilmRun {
  id: Id;
  sessionId: Id;
  archiveCode: string;
  filmSnapshot: Film;
  format: FilmFormat;
  ei: number;
  camera?: string;
  captureDate?: string;
  captureDateEnd?: string;
  description?: string;
  location?: string;
}

export interface StepRun {
  id: Id;
  sessionId: Id;
  stepId: string;
  status: StepStatus;
  plannedSec?: number;
  startedAt?: string;
  targetEndAt?: string;
  drainStartedAt?: string;
  drainCompletedAt?: string;
  actualDurationSec?: number;
  /** Dernière observation du chrono en cours : sert à repérer les alertes manquées. */
  lastSeenAt?: string;
  events: StepEvent[];
}

export interface StepEvent {
  type: 'agitationConfirmed' | 'agitationMissed' | 'clockChange' | 'noBatch' | 'interrupted';
  at: string;
  /** Instant concerné, en secondes depuis START. */
  atSec?: number;
  note?: string;
}

export interface DevelopmentEvaluation {
  id: Id;
  filmRunId: Id;
  contrast?: 'tooSoft' | 'balanced' | 'tooContrasty';
  density?: 'low' | 'correct' | 'high';
  shadowDetail?: 'weak' | 'satisfactory' | 'good';
  highlightDetail?: 'weak' | 'satisfactory' | 'good';
  grain?: 'fine' | 'moderate' | 'pronounced';
  sharpness?: string;
  defects?: string;
  rating?: number;
  observations?: string;
  evaluatedAt: string;
  updatedAt: string;
}

export type FeedbackKind = 'problem' | 'idea';

/** Problème ou idée signalé depuis l'application. Reste sur l'appareil, envoyé à Netlify quand c'est possible. */
export interface Feedback {
  id: Id;
  createdAt: string;
  kind: FeedbackKind;
  /** Écran ouvert au moment de l'appui sur l'ampoule. */
  screen: string;
  path: string;
  message: string;
  appVersion: string;
  device: string;
  sentAt?: string;
}

export interface ArchiveNamespace {
  id: Id;
  prefix: string;
  segment: string;
  counter: number;
}

export type ThemePreference = 'light' | 'dark' | 'system';
export type PaletteId = 'amber' | 'blue' | 'sage' | 'teal' | 'plum' | 'mono';
export type FontChoice = 'system' | 'sans' | 'serif' | 'mono';

export interface Appearance {
  theme: ThemePreference;
  palette: PaletteId;
  /** 0,85 à 1,5 */
  fontScale: number;
  fontFamily: FontChoice;
}

export interface Settings {
  id: 'app';
  theme: ThemePreference;
  sound?: boolean;
  /** 0 à 1 */
  volume?: number;
  vibration?: boolean;
  preAlert?: boolean;
  keepAwake?: boolean;
  wettingSec?: number;
  prewashDefault?: boolean;
  palette?: PaletteId;
  fontScale?: number;
  fontFamily?: FontChoice;
  /** Dernière sauvegarde complète téléchargée sur cet appareil. */
  lastBackupAt?: string;
  labelWidthMm?: number;
  labelHeightMm?: number;
}
