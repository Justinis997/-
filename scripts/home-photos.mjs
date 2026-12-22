import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function writeHomePhotos(root, records) {
  const latest = records.filter(photo => photo.date).slice(0, 3);
  writeFileSync(join(root, 'assets/js/home-photos.js'),
    `export const PHOTO_COUNT = ${records.length};\nexport const LATEST_PHOTOS = ${JSON.stringify(latest, null, 2)};\n`);
}
