import { memo, useEffect, useState } from 'react';
import { PALETTES, type Detail, type Role, type Scene, type Layer } from '../model';
import { assetReady, getAssetURL, loadAsset } from '../assets';
import { artwork } from '../svg';
export const Thumb = memo(function Thumb({
  objectKey,
  detail,
  role,
  palette,
  color,
}: {
  objectKey: string;
  detail: Detail;
  role: Role;
  palette: Scene['palette'];
  color?: Layer['color'];
}) {
  const [, refresh] = useState(0);
  const original = PALETTES[0];
  const recolor =
    color !== undefined ||
    palette.background.some((value, index) => value !== original.background[index]) ||
    (role === 'main' && palette.objects.some((value, index) => value !== original.objects[index]));
  const ready = assetReady(objectKey, detail, role);
  useEffect(() => {
    if (!recolor || ready) return;
    let active = true;
    void loadAsset(objectKey, detail, role).then(
      () => {
        if (active) refresh((value) => value + 1);
      },
      () => {
        /* Keep the source thumbnail if recoloring cannot load its SVG. */
      },
    );
    return () => {
      active = false;
    };
  }, [objectKey, detail, role, recolor, ready]);

  const src =
    recolor && ready
      ? 'data:image/svg+xml,' +
        encodeURIComponent(artwork({ key: objectKey, id: 'thumb', role, color }, detail, palette))
      : getAssetURL(objectKey, detail, role);
  return <img draggable={false} alt="" loading="lazy" decoding="async" src={src} />;
});
