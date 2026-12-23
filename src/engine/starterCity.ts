import { GRID_SIZE, type Direction, type TileKind } from './types';

export interface BlueprintEntry {
  x: number;
  z: number;
  kind: TileKind;
  level?: 1 | 2 | 3;
  rotation?: Direction;
}

/** Deterministic river centerline running gently north-to-south on the east side */
export function isRiverTile(x: number, z: number): boolean {
  // Curves gracefully between x=16 and x=18 so there's a distinct main district & industrial riverfront
  const riverX =
    z < 5 ? 16 :
    z < 10 ? 17 :
    z < 16 ? 16 :
    z < 20 ? 17 : 18;
  return x === riverX || x === riverX + 1;
}

/** Hand-crafted starter city so Frame 1 looks like a real shipped PC simulation */
export function buildStarterCityBlueprint(): BlueprintEntry[] {
  const entries: BlueprintEntry[] = [];
  const placed = new Set<string>();

  const put = (x: number, z: number, kind: TileKind, level: 1 | 2 | 3 = 1, rotation: Direction = 0) => {
    if (x < 0 || x >= GRID_SIZE || z < 0 || z >= GRID_SIZE) return;
    const key = `${x},${z}`;
    if (placed.has(key)) return;
    placed.add(key);
    entries.push({ x, z, kind, level, rotation });
  };

  // --- Primary Arterial Spine (East-West z=11, North-South x=9) ---
  for (let x = 2; x <= 20; x++) {
    put(x, 11, 'avenue');
  }
  for (let z = 3; z <= 20; z++) {
    put(9, z, 'avenue');
  }

  // Secondary cross-river bridge & southern arterial loop
  for (let x = 5; x <= 20; x++) {
    put(x, 16, 'road');
  }
  for (let x = 2; x <= 20; x++) {
    put(x, 6, 'road');
  }

  // Vertical residential & commercial grid streets
  for (let z = 3; z <= 20; z++) {
    put(5, z, 'road');
    put(13, z, 'road');
  }
  // East-side industrial riverfront spine (connects both bridges cleanly)
  for (let z = 6; z <= 18; z++) {
    put(20, z, 'road');
  }
  // Outer west residential loop & north/south connectors (no abrupt stubs!)
  for (let x = 5; x <= 13; x++) {
    put(x, 3, 'road');
    put(x, 20, 'road');
  }
  for (let z = 6; z <= 16; z++) {
    put(2, z, 'road');
  }
  for (let x = 2; x <= 5; x++) {
    put(x, 16, 'road');
  }

  // --- Civic & Utilities ---
  // Twin Gas Turbine Plants on far east industrial bank (healthy headroom on launch!)
  put(21, 7, 'power_gas', 1, 3);
  put(21, 18, 'power_gas', 1, 3);
  put(21, 8, 'substation', 1, 3);

  // Clean Solar Array in south-east meadow (opposite side of river)
  put(21, 14, 'power_solar', 1, 0);
  put(21, 15, 'power_solar', 1, 0);
  put(19, 14, 'substation', 1, 0);

  // West substation to keep residential voltage rock solid
  put(4, 14, 'substation', 1, 1);

  // Central Transit Hub right on main avenue spine
  put(10, 10, 'transit_hub', 1, 2);

  // Civic Parks (buffer residential from traffic & heat)
  put(7, 8, 'park', 1, 0);
  put(11, 13, 'park', 1, 1);
  put(4, 8, 'park', 1, 2);
  put(11, 5, 'park', 1, 3);

  // --- Commercial Downtown Core (around x=9, z=11 intersection) ---
  const commercial: Array<[number, number, 1 | 2 | 3, Direction]> = [
    [10, 12, 3, 0],
    [11, 12, 2, 0],
    [12, 12, 2, 3],
    [8, 10, 3, 2],
    [7, 10, 2, 2],
    [8, 12, 3, 0],
    [7, 12, 2, 1],
    [11, 10, 3, 2],
    [12, 10, 2, 3],
    [10, 9, 2, 2],
    [10, 13, 2, 0],
    [12, 9, 2, 3],
    [12, 13, 1, 3],
    [8, 9, 2, 1],
    [8, 13, 2, 1],
    [10, 7, 1, 2],
    [11, 7, 2, 2],
    [12, 7, 1, 3],
  ];
  for (const [x, z, lvl, rot] of commercial) put(x, z, 'commercial', lvl, rot);

  // --- Residential Neighborhoods (West & North-West & South-West) ---
  const residential: Array<[number, number, 1 | 2 | 3, Direction]> = [
    // West of x=5
    [3, 7, 1, 1], [4, 7, 2, 1],
    [3, 8, 2, 1],
    [3, 9, 2, 1], [4, 9, 2, 1],
    [3, 10, 2, 2], [4, 10, 3, 2],
    [3, 12, 2, 0], [4, 12, 3, 0],
    [3, 13, 1, 1], [4, 13, 2, 1],
    [3, 14, 1, 1],
    [3, 15, 2, 2], [4, 15, 2, 2],
    // North residential pocket (z=4..5)
    [6, 4, 2, 2], [7, 4, 2, 2], [8, 4, 3, 1],
    [6, 5, 2, 0], [7, 5, 2, 0], [8, 5, 2, 1],
    [10, 4, 2, 3], [11, 4, 2, 2], [12, 4, 1, 2],
    [10, 5, 2, 3], [12, 5, 2, 2],
    // Mid-west blocks (x=6..8)
    [6, 7, 2, 3], [7, 7, 2, 2], [8, 7, 2, 1],
    [6, 8, 2, 3], [8, 8, 3, 1],
    [6, 9, 2, 3],
    [6, 10, 2, 2],
    [6, 12, 2, 0],
    [6, 13, 2, 3], [7, 13, 2, 0],
    [6, 14, 2, 3], [7, 14, 2, 1], [8, 14, 2, 1],
    [6, 15, 1, 2], [7, 15, 2, 2], [8, 15, 2, 1],
    // South residential blocks (z=17..19)
    [6, 17, 2, 0], [7, 17, 2, 0], [8, 17, 2, 1],
    [6, 18, 1, 3], [7, 18, 2, 2], [8, 18, 2, 1],
    [6, 19, 1, 2], [7, 19, 1, 2], [8, 19, 2, 2],
    [10, 17, 2, 3], [11, 17, 2, 0], [12, 17, 1, 3],
    [10, 18, 1, 3], [11, 18, 2, 2], [12, 18, 1, 2],
    [10, 19, 1, 2], [11, 19, 1, 2], [12, 19, 1, 2],
    // Riverfront mid-rise residential terrace (x=14)
    [14, 7, 2, 3], [14, 8, 3, 3], [14, 9, 2, 3], [14, 10, 3, 3],
    [14, 12, 3, 3], [14, 13, 2, 3], [14, 14, 2, 3], [14, 15, 2, 3],
    // Extra south-east quiet block
    [10, 14, 2, 3], [11, 14, 2, 0], [12, 14, 1, 3],
    [10, 15, 2, 2], [11, 15, 2, 2], [12, 15, 1, 2],
  ];
  for (const [x, z, lvl, rot] of residential) put(x, z, 'residential', lvl, rot);

  // --- Industrial Riverfront District (East Bank x=19..21) ---
  const industrial: Array<[number, number, 1 | 2 | 3, Direction]> = [
    [19, 7, 2, 1],
    [19, 8, 3, 1],
    [19, 9, 2, 1],
    [19, 10, 3, 2],
    [19, 12, 3, 0],
    [19, 13, 2, 1],
    [21, 9, 2, 3],
    [21, 10, 2, 2],
    [21, 12, 2, 0],
    [21, 13, 1, 3],
    [19, 17, 2, 1],
    [21, 17, 2, 3],
    [20, 19, 1, 0],
    [19, 15, 1, 2],
  ];
  for (const [x, z, lvl, rot] of industrial) put(x, z, 'industrial', lvl, rot);

  return entries;
}
