import * as T from 'three';
import { isSharedToonResource } from './ToonMaterials';

/** Collect before disposing: one geometry or artwork can be referenced by several meshes. */
export function releaseCourtResources(root: T.Object3D): void {
  root.removeFromParent();
  const geometry = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  root.traverse((object) => {
    if (object instanceof T.Mesh || object instanceof T.Points) {
      geometry.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (isSharedToonResource(material)) continue;
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof T.Texture && !isSharedToonResource(value)) textures.add(value);
        }
      }
    }
    if (object instanceof T.InstancedMesh) object.dispose();
    if (object instanceof T.DirectionalLight || object instanceof T.SpotLight || object instanceof T.PointLight) object.shadow.dispose();
  });
  textures.forEach(value => value.dispose());
  materials.forEach(value => value.dispose());
  geometry.forEach(value => value.dispose());
  root.clear();
}