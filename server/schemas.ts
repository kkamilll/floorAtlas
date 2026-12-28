import { z } from 'zod';

z.config(z.locales.pl());

const username = z
  .string()
  .trim()
  .min(3, 'Login musi mieć co najmniej 3 znaki.')
  .max(32, 'Login może mieć maksymalnie 32 znaki.')
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Login może zawierać tylko litery, cyfry oraz znaki _ . -');

const newPassword = z
  .string()
  .min(8, 'Hasło musi mieć co najmniej 8 znaków.')
  .max(128, 'Hasło jest zbyt długie.');

const role = z.enum(['admin', 'editor', 'viewer']);

export const IdSchema = z
  .string()
  .max(64, 'Nieprawidłowy identyfikator.')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Nieprawidłowy identyfikator.');

export const UserIdSchema = z.coerce.number('Nieprawidłowe ID użytkownika.').int().positive();

export const AuthSetupSchema = z.object({
  username,
  password: newPassword,
  setupToken: z.string().max(256).optional().default('')
});

export const AuthLoginSchema = z.object({
  username: z.string('Podaj login i hasło.').trim().min(1, 'Podaj login i hasło.').max(32),
  password: z.string('Podaj login i hasło.').min(1, 'Podaj login i hasło.').max(128)
});

export const ChangeOwnPasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword
});

export const UserCreateSchema = z.object({ username, password: newPassword, role: role.default('editor') });
export const UserUpdateSchema = z.object({ role: role.optional(), password: newPassword.optional() });

export const SearchTypesSchema = z
  .string()
  .max(2000)
  .default('')
  .transform((list) => list.split(',').filter(Boolean));

const buildingFields = {
  name: z.string().trim().min(1, 'Podaj nazwę budynku.').max(100),
  address: z.string().trim().max(180),
  description: z.string().trim().max(300)
};

export const BuildingCreateSchema = z.object({
  name: buildingFields.name,
  address: buildingFields.address.default(''),
  description: buildingFields.description.default('')
});
export const BuildingUpdateSchema = z.object(buildingFields).partial();

const floorFields = {
  buildingId: IdSchema,
  name: z.string().trim().min(1, 'Podaj nazwę piętra.').max(100),
  floorNumber: z.number().int().min(-10).max(200),
  description: z.string().trim().max(240)
};

export const FloorCreateSchema = z.object({
  buildingId: floorFields.buildingId,
  name: floorFields.name,
  floorNumber: floorFields.floorNumber.default(0),
  description: floorFields.description.default(''),
  cloneFromId: IdSchema.optional()
});
export const FloorUpdateSchema = z.object(floorFields).partial();

const coordinate = z.number().min(-50000).max(50000);
const dimension = z.number().min(4).max(20000);
const elementId = z.string().min(1).max(80);

export const CustomAssetSchema = z.object({
  name: z.string('Podaj nazwę obiektu.').trim().min(1, 'Podaj nazwę obiektu.').max(60),
  width: dimension,
  height: dimension,
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Nieprawidłowy kolor.'),
  isDevice: z.boolean().default(false),
  icon: z.string().max(32, 'Wybierz jedną emotkę.').default('')
});

/** Podkład może być większy od obiektów: obejmuje cały zakład. */
const underlaySize = z.coerce.number().min(10).max(40000);
const underlayPosition = z.coerce.number().min(-100000).max(100000);
export const UnderlaySchema = z.object({
  x: underlayPosition,
  y: underlayPosition,
  width: underlaySize,
  height: underlaySize,
  rotation: z.coerce.number().min(-360).max(360),
  opacity: z.coerce.number().min(0.05).max(1)
});

const MapElementSchema = z.object({
  id: elementId,
  type: z.string().min(1).max(64),
  x: coordinate,
  y: coordinate,
  width: dimension,
  height: dimension,
  rotation: z.number().min(-360).max(360).default(0),
  locked: z.boolean().default(false),
  props: z
    .record(z.string().max(64), z.union([z.string().max(500), z.number(), z.boolean(), z.null()]))
    .default({})
});

const CableSchema = z.object({
  id: elementId,
  fromId: elementId,
  toId: elementId,
  type: z.enum(['lan', 'fiber', 'power', 'hdmi']).default('lan'),
  color: z.string().max(32).optional(),
  label: z.string().max(120).default('')
});

export const FloorStateSchema = z.object({
  elements: z.array(MapElementSchema).max(2500, 'Rzut może mieć maksymalnie 2500 obiektów.'),
  cables: z.array(CableSchema).max(5000, 'Rzut może mieć maksymalnie 5000 kabli.').default([]),
  /**
   * Znacznik wersji, na której klient pracował (`savedAt` z ostatniego odczytu lub zapisu).
   * Pominięcie pola wymusza nadpisanie.
   */
  baseVersion: z.string().max(40).nullable().optional()
});
