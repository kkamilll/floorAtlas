import { Router } from 'express';
import { db } from '../db.js';
import { HttpError, newId, parse } from '../http.js';
import { CustomAssetSchema, IdSchema } from '../schemas.js';
import { canRead, canWrite } from '../security.js';

export const customAssetsRouter = Router();

const MAX_ASSETS = 200;

interface AssetRow {
  id: string;
  name: string;
  width: number;
  height: number;
  color: string;
  isDevice: number;
  icon: string;
}

function readAssets() {
  const rows = db
    .prepare('SELECT id, name, width, height, color, is_device AS isDevice, icon FROM custom_assets')
    .all() as unknown as AssetRow[];
  return rows
    .map((row) => ({ ...row, isDevice: row.isDevice === 1 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true }));
}

function assertNameIsFree(name: string, ownId?: string) {
  const key = name.toLowerCase();
  if (readAssets().some((asset) => asset.id !== ownId && asset.name.toLowerCase() === key)) {
    throw new HttpError(409, `Obiekt „${name}” już jest na liście.`);
  }
}

customAssetsRouter.get('/', ...canRead, (_req, res) => {
  res.json(readAssets());
});

customAssetsRouter.post('/', ...canWrite, (req, res) => {
  const { name, width, height, color, isDevice, icon } = parse(CustomAssetSchema, req.body);
  assertNameIsFree(name);
  if (readAssets().length >= MAX_ASSETS) {
    throw new HttpError(400, `Lista może mieć najwyżej ${MAX_ASSETS} własnych obiektów.`);
  }
  const id = newId('own');
  db.prepare(
    'INSERT INTO custom_assets (id, name, width, height, color, is_device, icon) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, name, width, height, color, Number(isDevice), icon);
  res.status(201).json({ id });
});

customAssetsRouter.put('/:id', ...canWrite, (req, res) => {
  const id = parse(IdSchema, req.params.id);
  const { name, width, height, color, isDevice, icon } = parse(CustomAssetSchema, req.body);
  assertNameIsFree(name, id);
  const { changes } = db
    .prepare('UPDATE custom_assets SET name = ?, width = ?, height = ?, color = ?, is_device = ?, icon = ? WHERE id = ?')
    .run(name, width, height, color, Number(isDevice), icon, id);
  if (!changes) throw new HttpError(404, 'Tego obiektu nie ma już na liście.');
  res.json({ success: true });
});

customAssetsRouter.delete('/:id', ...canWrite, (req, res) => {
  db.prepare('DELETE FROM custom_assets WHERE id = ?').run(parse(IdSchema, req.params.id));
  res.json({ success: true });
});
