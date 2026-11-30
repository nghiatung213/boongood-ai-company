/**
 * Shared Three.js resource cleanup & static transform helpers
 * following threejs-performance best practices.
 */

/**
 * Recursively disposes geometries, textures on materials, materials, and renderer object state.
 */
export function disposeObject3D(root) {
  if (!root) return;
  const disposedGeoms = new Set();
  const disposedMats = new Set();
  const disposedTextures = new Set();

  root.traverse((child) => {
    if (child.geometry && !disposedGeoms.has(child.geometry)) {
      child.geometry.dispose();
      disposedGeoms.add(child.geometry);
    }

    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        for (const value of Object.values(mat)) {
          if (value && value.isTexture && !disposedTextures.has(value)) {
            value.dispose();
            disposedTextures.add(value);
          }
        }
        mat.dispose();
        disposedMats.add(mat);
      }
    }

    if (typeof child.dispose === 'function') {
      child.dispose();
    }
  });
}

/**
 * Freezes local matrix recomposition for static meshes/groups that never move at runtime,
 * eliminating redundant per-frame matrix updates during scene.updateMatrixWorld().
 */
export function freezeStaticTransforms(root) {
  if (!root) return;
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });
}
