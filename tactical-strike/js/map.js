/* ============================================================
 *  map.js — КАРТА (АРЕНА)
 *  Карта описана массивом LAYOUT: каждая строка — один «коробчатый»
 *  объект (стена, ящик, контейнер). Хочешь новое укрытие —
 *  просто добавь строку.
 *
 *  Система координат: X — восток/запад, Z — север/юг, Y — вверх.
 *  Центр арены в (0, 0). Арена от -30 до +30 по X и Z.
 * ============================================================ */

TS.Map = (function () {
  const cfg = TS.CONFIG.map;

  // [x, z, ширина по X, глубина по Z, высота, тип, y-основания (необязательно)]
  // Типы: 'brick', 'concrete', 'crate', 'metal'
  // Ящики: маленький 0.9 (на него можно запрыгнуть), средний 1.3, большой 2.2
  const LAYOUT = [
    // --- Длинные бетонные стены, делящие арену на линии ---
    [-12, -4, 1, 14, 3.5, 'concrete'],
    [12, 4, 1, 14, 3.5, 'concrete'],
    [0, -13, 12, 1, 3, 'concrete'],
    [0, 13, 12, 1, 3, 'concrete'],

    // --- Кирпичные Г-образные стенки у углов ---
    [20, -10, 8, 1, 3, 'brick'],
    [24, -14, 1, 8, 3, 'brick'],
    [-20, 10, 8, 1, 3, 'brick'],
    [-24, 14, 1, 8, 3, 'brick'],

    // --- Центр: штабель ящиков ---
    [0, 0, 2.2, 2.2, 2.2, 'crate'],
    [0, 0, 1.3, 1.3, 1.3, 'crate', 2.2],   // ящик сверху
    [2.3, 0.5, 1.3, 1.3, 1.3, 'crate'],
    [-1.8, -1.8, 0.9, 0.9, 0.9, 'crate'],

    // --- Ящики в углах ---
    [-20, -20, 2.2, 2.2, 2.2, 'crate'],
    [-17.8, -20.4, 1.3, 1.3, 1.3, 'crate'],
    [-21, -17, 0.9, 0.9, 0.9, 'crate'],
    [20, 20, 2.2, 2.2, 2.2, 'crate'],
    [17.8, 20.4, 1.3, 1.3, 1.3, 'crate'],
    [21, 17, 0.9, 0.9, 0.9, 'crate'],

    // --- Разбросанные укрытия ---
    [6, 7, 2.2, 2.2, 2.2, 'crate'],
    [-6, -7, 2.2, 2.2, 2.2, 'crate'],
    [8, -7.5, 1.3, 1.3, 1.3, 'crate'],
    [-8, 7.5, 1.3, 1.3, 1.3, 'crate'],
    [17, -5, 1.3, 1.3, 1.3, 'crate'],
    [-17, 5, 1.3, 1.3, 1.3, 'crate'],
    [0, 22, 2.2, 2.2, 2.2, 'crate'],
    [2, 22.6, 0.9, 0.9, 0.9, 'crate'],
    [-3.5, -20, 2.2, 2.2, 2.2, 'crate'],
    [3.5, -19.5, 1.3, 1.3, 1.3, 'crate'],
    [-5, -18.8, 0.9, 0.9, 0.9, 'crate'],

    // --- Металлические контейнеры ---
    [-23, -2, 2.5, 7, 2.6, 'metal'],
    [23, 2, 2.5, 7, 2.6, 'metal'],
    [10, 22, 7, 2.5, 2.6, 'metal'],
    [-10, -22, 7, 2.5, 2.6, 'metal'],
  ];

  // Точки появления врагов (у краёв арены)
  const SPAWN_POINTS = [
    [-26, -26], [26, -26], [-26, 26], [26, 26],
    [-27, 0], [27, 0], [0, 27], [0, -27],
    [-14, 26], [14, 26], [-14, -26], [14, -26],
  ];

  // Масштаб текстуры (сколько метров на один повтор) для каждого типа.
  // null = текстура растягивается на всю грань (для ящиков — один ящик на грань)
  const TEXTURE_SCALE = { brick: 3, concrete: null, crate: null, metal: 2.6 };

  const colliders = [];   // THREE.Box3 — для столкновений
  const meshes = [];      // меши — для попаданий пуль
  const materials = {};

  function createMaterials() {
    const T = TS.Textures;
    materials.floor = new THREE.MeshStandardMaterial({ map: T.get('floor'), roughness: 0.95 });
    materials.brick = new THREE.MeshStandardMaterial({ map: T.get('brick'), roughness: 0.9 });
    materials.concrete = new THREE.MeshStandardMaterial({ map: T.get('concrete'), roughness: 0.92 });
    materials.crate = new THREE.MeshStandardMaterial({ map: T.get('crate'), roughness: 0.8 });
    materials.metal = new THREE.MeshStandardMaterial({ map: T.get('metal'), roughness: 0.6, metalness: 0.3 });
  }

  // Растягивает UV-координаты коробки по реальным размерам граней,
  // чтобы кирпичи на длинной стене не были «растянутыми».
  // Порядок граней BoxGeometry: +X, -X, +Y, -Y, +Z, -Z
  function scaleBoxUVs(geo, w, h, d, scale) {
    const uv = geo.attributes.uv;
    const faceSize = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      const s = scale || faceSize[f][1]; // null → масштаб по высоте грани
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * faceSize[f][0] / s, uv.getY(i) * faceSize[f][1] / s);
      }
    }
    uv.needsUpdate = true;
  }

  // Создаёт коробку: меш + коллайдер
  function addBox(scene, x, z, w, d, h, type, y = 0) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (type !== 'crate') scaleBoxUVs(geo, w, h, d, TEXTURE_SCALE[type]);
    const mesh = new THREE.Mesh(geo, materials[type]);
    mesh.position.set(x, y + h / 2, z);
    // небольшой случайный поворот текстуры ящиков не нужен — оставляем ровно
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.push(mesh);

    const box = new THREE.Box3(
      new THREE.Vector3(x - w / 2, y, z - d / 2),
      new THREE.Vector3(x + w / 2, y + h, z + d / 2)
    );
    colliders.push(box);
    return mesh;
  }

  function build(scene) {
    createMaterials();
    const size = cfg.size, half = size / 2;

    // --- Пол ---
    const floorGeo = new THREE.PlaneGeometry(size + 2, size + 2);
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (size + 2) / 4, uv.getY(i) * (size + 2) / 4);
    const floor = new THREE.Mesh(floorGeo, materials.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    meshes.push(floor);

    // --- Внешние стены по периметру ---
    const wh = cfg.wallHeight, t = 1;
    addBox(scene, 0, -half - t / 2, size + t * 2, t, wh, 'brick');
    addBox(scene, 0, half + t / 2, size + t * 2, t, wh, 'brick');
    addBox(scene, -half - t / 2, 0, t, size, wh, 'brick');
    addBox(scene, half + t / 2, 0, t, size, wh, 'brick');

    // --- Объекты из LAYOUT ---
    LAYOUT.forEach(([x, z, w, d, h, type, y]) => addBox(scene, x, z, w, d, h, type, y || 0));
  }

  return {
    build,
    colliders,
    meshes,
    spawnPoints: SPAWN_POINTS,
  };
})();
