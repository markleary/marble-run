import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Racer } from './ui';
import type { Highlight } from './highlights';
import type { MarbleState, RaceSimulation } from './simulation';
import { FIXED_DT } from './simulation';
import type { CourseTrack } from './track';
import type { CourseId } from './courses/catalog';
import type { RaceCheckpoint } from './checkpointRace';
import { cruxJumps } from './courses/crux';
import { cruxObstacleBoards, type CruxBoardId } from './courses/cruxObstacles';
import { checkpointRack } from './courses/checkpointRack';
import { wireworksCue } from './courses/wireworks';
import wireworks from './courses/wireworks-layout.json';
import { frostlineCue } from './courses/frostline';
import { afterglowCue } from './courses/afterglow';
import { santaCue } from './courses/santaObstacles';
import { cyberCue, skyCabs } from './courses/cyber';
import { mailCue } from './courses/mail';
import { breakfastCue } from './courses/breakfastObstacles';
import { tiltCue } from './courses/tiltObstacles';
import { motorwayCue, motorwayJumps } from './courses/motorway';
import { motorwayStuntVehicle } from './motorwayScenery';
import { createCourseScenery, type CourseScenery } from './scenery';
import keplerNebula from './assets/kepler-nebula.jpg';
import { createKeplerTrails } from './keplerTrails';
import { keplerStars } from './keplerStars';
import { marbleContacts } from './marbleContacts';
import { spectralPaint } from './spectralMarbles';
import { spectralFan, spectralFanFrame } from './courses/spectralFan';
import { spectralOffset } from './courses/spectral';
import { spectralDial } from './courses/spectralCheckpoints';
import { ChaseCamera, fitDistance, PACK_LENGTH } from './cameraFraming';

const sunOffset = new THREE.Vector3(-18, 38, -22);
const shadowRight = new THREE.Vector3(0, 1, 0).cross(sunOffset).normalize();
const shadowUp = new THREE.Vector3().crossVectors(sunOffset, shadowRight).normalize();

type Offset = [number, number, number];
interface Shot { offset: Offset; portraitOffset?: Offset; anchor?: number; fixed?: boolean; followPack?: boolean; trackRelative?: boolean; aimHeight?: number; holdPastEnd?: number }
// Forward, height and lateral offsets. The low uphill blade view shows lanes
// parting, while the elevated corner view exposes the elbow's two openings.
const obstacleViews: Record<CruxBoardId, Offset> = {
  bumper: [-6.7, 5.8, -2.1], blade: [-9.2, 4.6, .95],
  volume: [-8.6, 6.2, 2.7], return: [-7.8, 7.6, 1.6],
};
function follow(offset: Offset, portraitOffset: Offset, aimHeight = .22): Shot {
  return { offset, portraitOffset, aimHeight, trackRelative: true };
}
const shots: Record<CourseId, Shot[]> = {
  mail: [
    follow([8.2, 6.6, 6], [9, 7, 1.9]),
    follow([-5, 10, 6.2], [-7.5, 10.5, 1]),
    follow([-6, 8, -6], [-7.5, 8.2, -2.6]),
    follow([-5.7, 7.6, -6.5], [-7.6, 8.5, -2.4]),
    follow([5, 7.4, 6.7], [7.5, 7.9, 1.9]),
    follow([-4.6, 10.8, 5.4], [-5.5, 11, 1]),
    follow([-5.8, 7.4, -6.5], [-7.1, 8, -2.2]),
    // Move along the fork in one overhead shot before dropping behind the merge.
    { ...follow([-1.6, 20, -5], [-5, 22, 0]), holdPastEnd: 1 },
    follow([-7.4, 9.2, -.7], [-8.5, 8, -.4]),
    follow([-5.6, 9, 6.2], [-7.2, 9.4, 2]),
    follow([-7.8, 6.4, 4], [-8.5, 7, 1.1]),
  ],
  cyber: [
    follow([9.4, 4.5, -3.5], [9, 5.4, -1.4]),
    follow([-8.3, 6.2, 3.6], [-8.5, 6.9, 1]),
    follow([-7.2, 8.8, -4.6], [-8, 8, -1.7]),
    follow([7.6, 6.8, -5.3], [8, 7.4, -2]),
    follow([-6.6, 8.1, 5.4], [-7.5, 8, 1.7]),
    follow([-8.3, 6.9, -3.7], [-8, 7.8, -1]),
    follow([7.4, 6, 5.9], [8, 7, 1.5]),
    follow([-6.5, 11.2, -1.8], [-7.2, 10.6, -.5]),
    follow([-7.8, 7, 4.4], [-8.5, 8, 1.7]),
    follow([7, 7.5, -4.8], [8, 7.2, -1.8]),
    follow([-7.4, 7, -4.9], [-8.5, 8, -1]),
    follow([-8.3, 7, 3.5], [-8, 7, 1]),
    follow([6.7, 7, 5.8], [8, 7, 1.8]),
    follow([-6.8, 8.1, 4], [-7.5, 8.6, 1.2]),
    follow([-9.2, 4.7, -2.7], [-9, 5.6, -.9]),
  ],
  breakfast: [
    { offset: [8.6, 5.3, -5.6], portraitOffset: [9.2, 6, -2.3], trackRelative: true },
    { offset: [-5.9, 5.6, 8.7], portraitOffset: [-8, 6.8, 3.7], trackRelative: true, aimHeight: .5, holdPastEnd: -4 },
    { offset: [-4.7, 10.7, -7.6], portraitOffset: [-6.4, 8.1, -4.7], trackRelative: true, aimHeight: .7 },
    { offset: [-6.4, 11.6, -7.7], portraitOffset: [-7, 10.6, -1.3], trackRelative: true },
    { offset: [-5.2, 9.6, 7.6], portraitOffset: [-6, 7.3, 5.7], trackRelative: true },
    { offset: [-6.5, 8.7, 6.7], portraitOffset: [-7.6, 8.6, 1.4], trackRelative: true },
    { offset: [7.5, 4.2, 5.5], portraitOffset: [8.6, 5.5, 2.3], trackRelative: true },
    { offset: [-5.1, 10.3, -7.6], portraitOffset: [-6.3, 8.7, -4.4], trackRelative: true },
    { offset: [-6.5, 7.9, 8.4], portraitOffset: [-7.8, 8.6, 2.7], trackRelative: true, aimHeight: .4 },
    { offset: [-7.5, 4.6, -5.8], portraitOffset: [-8.4, 5.6, -1.8], trackRelative: true },
  ],
  tilt: [
    { offset: [8, 5, 6], portraitOffset: [9.2, 6, 2.3], trackRelative: true },
    { offset: [-6.7, 7, 7.4], portraitOffset: [-8, 7.7, 2], trackRelative: true },
    { offset: [4, 11, 6], trackRelative: true },
    { offset: [-8.3, 5.6, -4.2], portraitOffset: [-8, 6.4, -.9], trackRelative: true },
    { offset: [-3.5, 8.8, 6.4], portraitOffset: [-6, 8.4, 1.6], trackRelative: true },
    { offset: [-5.4, 8.1, -6.6], trackRelative: true },
    { offset: [-9, 5.2, 5.4], portraitOffset: [-8, 7, 1.7], trackRelative: true, aimHeight: .45 },
    { offset: [-4.6, 7.2, -7.4], portraitOffset: [-8.5, 6.9, -1.9], trackRelative: true },
    { offset: [-2, 11, 6], trackRelative: true },
    { offset: [-7.6, 9.3, -3.2], portraitOffset: [-7, 9.4, -.75], trackRelative: true },
    { offset: [-5.6, 4.6, 6.1], portraitOffset: [-8.6, 5.3, 1.1], trackRelative: true },
  ],
  prism: [
    { offset: [4.5, 4.2, -7.8] }, { offset: [4.5, 4.2, -7.8] },
    { offset: [7.7, 8.2, -4.4], anchor: 0.22 }, { offset: [-3.8, 5, 8.6] },
    { offset: [-8.5, 8, 4.8], anchor: 0.2 }, { offset: [4.8, 4.5, 8.3] },
  ],
  timber: [
    { offset: [4.2, 5.4, -8.8] },
    { offset: [2, 11.5, -10.2], trackRelative: true },
    { offset: [1.6, 8.6, -9], trackRelative: true },
    { offset: [7.8, 12, 4.5], followPack: true },
    { offset: [-5.8, 5.1, 8.4] },
    { offset: [9, 7.7, -8.6], portraitOffset: [-1.4, 5.1, -5.9], anchor: .67, holdPastEnd: 1.5 },
    { offset: [-5.8, 5.1, 8.4] },
  ],
  wireworks: [
    { offset: [4, 5.5, -8.5] }, { offset: [6, 4.5, -9] },
    { offset: [7.5, 6.5, -4] },
    { offset: [13, 21, 2], portraitOffset: [0.5, 22, -9], fixed: true },
    follow([-5, 9.4, 7.2], [-6.5, 9, 2.2]),
    follow([-5.2, 7.8, 8.2], [-7, 7.9, 1.8]),
    follow([-5.5, 9.8, 6.4], [-6, 8.6, 2.4]),
    follow([-9, 6.5, 10], [-11, 5.5, 4.3]),
    follow([5.6, 5.8, 7], [7.5, 6.7, 2.2]),
    follow([-6.3, 7.2, 6.8], [-7.8, 7, 2]),
    follow([-5.5, 9.2, 6.4], [-7.2, 8.5, 1.6]),
  ],
  frostline: [
    { offset: [3.2, 5.8, -9.4] }, { offset: [2, 10, -10.5], anchor: 0.12 },
    { offset: [3, 12, -3], followPack: true }, { offset: [13, 20, 2], portraitOffset: [0.4, 20, -8], fixed: true },
    { offset: [-5.4, 10.8, -3.8], portraitOffset: [-7.5, 9, -1], trackRelative: true, holdPastEnd: 1.5 },
    { offset: [-4.5, 9.4, -6.8], portraitOffset: [-7, 6.7, -1.1], trackRelative: true },
    { offset: [2.6, 5.8, 9.6], portraitOffset: [7.5, 6.2, 3.5] },
  ],
  motorway: [
    { offset: [9.8, 4.0, -4.6], aimHeight: .6, trackRelative: true },
    { offset: [-5.0, 4.7, 7.0], portraitOffset: [-7.5, 5.1, 3.2], trackRelative: true },
    { offset: [-6.8, 7.6, -4.8], trackRelative: true },
    { offset: [-6, 5.1, 5.2], trackRelative: true },
    { offset: [-6.7, 6.2, 5.4], portraitOffset: [-7.6, 5.6, .9], trackRelative: true },
    { offset: [-6.8, 7.6, 4.8], trackRelative: true },
    { offset: [-6.2, 5.2, 5.4], trackRelative: true },
    { offset: [-6.0, 5.2, -6.3], portraitOffset: [-7.6, 5.5, -2.2], trackRelative: true },
    { offset: [-6.8, 7.6, -4.8], trackRelative: true },
    { offset: [-6.3, 5.1, 5.7], trackRelative: true },
    { offset: [-7.7, 6.1, 3.5], portraitOffset: [-7.5, 5.6, .9], trackRelative: true },
    { offset: [-6.7, 4.8, -4.8], trackRelative: true },
  ],
  santa: [
    { offset: [9, 3.1, -5.5], aimHeight: .95, trackRelative: true },
    { offset: [-6.8, 4.9, -6.6], portraitOffset: [-7.8, 5.4, -3], aimHeight: .45, trackRelative: true },
    { offset: [-2.4, 4.4, -15.2], aimHeight: 2, trackRelative: true },
    { offset: [-7.6, 4.4, 5.9], portraitOffset: [-7.6, 5.1, 2.4], aimHeight: .5, trackRelative: true },
    { offset: [-4.5, 5.6, 10.9], portraitOffset: [-6.4, 6.8, 3.8], aimHeight: 1.1, trackRelative: true },
    { offset: [-6.5, 3.3, 6.5], aimHeight: .55, trackRelative: true },
    { offset: [-7.8, 4.5, 5.1], aimHeight: .65, trackRelative: true },
    // In portrait look down the mail chute. A sidelong camera backs into the snowy cottage roofs.
    { offset: [-7.7, 4.6, -3.4], portraitOffset: [-7.9, 5.2, -.65], aimHeight: .55, trackRelative: true },
  ],
  orrery: [
    { offset: [4, 6, -9], trackRelative: true },
    { offset: [-3, 7, 9], trackRelative: true },
    { offset: [2, 12, -5], trackRelative: true },
    { offset: [3, 20, 14], portraitOffset: [13, 18, 1], fixed: true },
    { offset: [3, 9, -11], trackRelative: true },
    { offset: [9, 2.8, -3], portraitOffset: [7, 1.15, -1], trackRelative: true, holdPastEnd: -5 },
    { offset: [1.6, 8, 8], trackRelative: true },
    { offset: [4, 6, 9], trackRelative: true },
  ],
  crux: [
    { offset: [4, 5.4, 8.6] }, { offset: [-4, 4.4, 8.4] },
    { offset: [-2.5, 5.8, 7.3], trackRelative: true },
    { offset: [5.8, 5.7, -8.8], portraitOffset: [6.8, 6.5, -5.4], trackRelative: true },
    { offset: [4, 8.1, -7.4], trackRelative: true },
    { offset: [-7.1, 4.2, 7.5] }, { offset: [-3, 6.7, 7.8], trackRelative: true },
    { offset: [-3.8, 6.1, 9.3] }, { offset: [-1.5, 8.7, -7.2], trackRelative: true },
    { offset: [-5, 5.4, 8.4] }, { offset: [3.2, 4.7, 8.1], trackRelative: true },
    { offset: [-4.5, 5.1, 8.2] },
  ],
  tideglass: [
    { offset: [4, 6, 9] }, { offset: [2, 8, 10] },
    { offset: [6, 11, -9], trackRelative: true }, { offset: [4.5, 13, 5] },
    { offset: [2, 8, 10], trackRelative: true }, { offset: [4, 10, 10] },
    { offset: [-4, 8, 9] }, { offset: [4, 6, 10] },
  ],
  spectral: [
    { offset: [10, 4.5, 3.3], portraitOffset: [10.4, 4.2, .8], trackRelative: true },
    { offset: [-6.3, 5.5, 6.4], trackRelative: true },
    { offset: [-7.2, 16.2, -.8], trackRelative: true },
    { offset: [-6.8, 6.9, 6.3], trackRelative: true },
    { offset: [-1.9, 8.5, -8.4], trackRelative: true },
    { offset: [-7.4, 5.8, 6.4], trackRelative: true },
    { offset: [-3.2, 10.3, 9.3], trackRelative: true },
    { offset: [-6.7, 6.9, 6.3], trackRelative: true },
    { offset: [-6.5, 8.8, -6.3], trackRelative: true },
    { offset: [-6.6, 5.5, 6.4], trackRelative: true },
    // Look down the center of the reversal so neither raised outer rail crosses the finalists.
    { offset: [-5.5, 16, 0], portraitOffset: [-4.5, 10, 0], trackRelative: true },
  ],
  kepler: [
    { offset: [4, 5.5, 10], trackRelative: true },
    { offset: [-4, 7.5, 10], trackRelative: true },
    { offset: [-2, 8.5, -11], trackRelative: true },
    { offset: [-5, 6.5, 10], trackRelative: true },
    { offset: [2, 7, 10], trackRelative: true },
    { offset: [-4, 5.8, 12], trackRelative: true },
    // Track the balls across the empty span and through first contact down the catch deck.
    { offset: [1.5, 6.6, 17.5], portraitOffset: [5.5, 5.4, 11], trackRelative: true, holdPastEnd: 12 },
    { offset: [-6.2, 7.5, 6.8], trackRelative: true },
    // Look down the open trough so its high outside shoulder never fills the foreground.
    { offset: [-7.8, 8.5, 4.8], portraitOffset: [-8.4, 7.1, 3.2], trackRelative: true },
    { offset: [-5.4, 7.0, 6.8], trackRelative: true },
  ],
  afterglow: [
    { offset: [7.1, 4.4, 4.8], trackRelative: true },
    { offset: [-3.0, 6.8, 7.8], portraitOffset: [-6.4, 5.9, 4.8], trackRelative: true },
    { offset: [-4.3, 7.4, 5.3], portraitOffset: [-6, 7.5, 3.9], trackRelative: true },
    // Stay low and near the axis beneath the upper raceway at both crossings.
    { offset: [-7.5, 3.1, 0], portraitOffset: [6.4, 1.65, -.3], trackRelative: true },
    { offset: [-4.8, 8.5, -5.5], portraitOffset: [-6.1, 7.4, -3.5], trackRelative: true },
    { offset: [6.2, 4.5, -2.8], portraitOffset: [5.9, 3.6, -1.65], trackRelative: true },
    // Look down both crossfader slots as the finalists leave the last rack.
    { offset: [-7.8, 7.3, 4.0], portraitOffset: [-6.2, 3.3, -.1], trackRelative: true },
  ],
};

const settings: Record<CourseId, { sky: string; fog: string; haze: number; preview: Offset; finishApproach?: number }> = {
  mail: { sky: '#111d36', fog: '#1e3051', haze: .012, preview: [14.4, 8.9, 8.4], finishApproach: 6 },
  cyber: { sky: '#302153', fog: '#453474', haze: .012, preview: [-12, 4, 4], finishApproach: 6 },
  breakfast: { sky: '#c9ebf2', fog: '#fff0da', haze: .006, preview: [29, 15, 24], finishApproach: 6 },
  tilt: { sky: '#221743', fog: '#422d67', haze: .0035, preview: [7, 10, 27], finishApproach: 6 },
  prism: { sky: '#dedfd6', fog: '#e5e5db', haze: 0.006, preview: [0.57, 0.83, -1.28] },
  frostline: { sky: '#b8d8e8', fog: '#cedfe7', haze: 0.004, preview: [.35, 1.05, 1.35] },
  motorway: { sky: '#e4e8d9', fog: '#dbe1d4', haze: .0032, preview: [-13, 11, 14], finishApproach: 5.0 },
  santa: { sky: '#192d45', fog: '#748699', haze: .0022, preview: [58, 20, 14], finishApproach: 5.2 },
  timber: { sky: '#edd5b3', fog: '#e6d4bd', haze: 0.005, preview: [0.9, 0.95, 1.2] },
  wireworks: { sky: '#b4cbd0', fog: '#c4d0cc', haze: 0.004, preview: [-17.5, 11.3, 20.8], finishApproach: 6 },
  orrery: { sky: '#17283c', fog: '#293c55', haze: 0.003, preview: [0.52, 1.05, 1.27], finishApproach: 2.8 },
  crux: { sky: '#d0d9d6', fog: '#cad4d0', haze: 0.00165, preview: [0.49, 1.06, 1.44] },
  tideglass: { sky: '#cbe1d3', fog: '#d1e2d8', haze: 0.0042, preview: [0.48, 1.28, 1.45] },
  spectral: { sky: '#090f21', fog: '#141c37', haze: .0034, preview: [.82, 1.16, 1.28] },
  kepler: { sky: '#070b18', fog: '#18203c', haze: 0.0014, preview: [-0.53, 0.85, 1.38] },
  afterglow: { sky: '#111030', fog: '#211832', haze: .0019, preview: [-.58, .72, 1.24], finishApproach: 5 },
};

function disposeScenery(root: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
    geometries.add(object.geometry);
    for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  for (const mat of materials) {
    for (const resource of Object.values(mat)) if (resource instanceof THREE.Texture) textures.add(resource);
    mat.dispose();
  }
  for (const geo of geometries) geo.dispose();
  for (const tex of textures) tex.dispose();
}

function marblePaint(racer: Racer, ornament = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = racer.color;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#fff5d9';
  ctx.fillRect(0, 95, 512, 5);
  ctx.fillRect(0, 108, 512, 38);
  ctx.fillRect(0, 154, 512, 5);
  if (ornament) {
    // Gilt rings and hand-painted stars wrap the glass without covering the racer's livery.
    ctx.fillStyle = '#edbe66';
    for (const y of [88, 102, 150, 164]) ctx.fillRect(0, y, 512, 2);
    for (const y of [71, 185]) {
      for (let x = 16; x < 512; x += 32) {
        const h = x % 64 === 16 ? 9 : 4;
        ctx.beginPath();
        ctx.moveTo(x, y - h);
        ctx.quadraticCurveTo(x + 1, y - 1, x + h * .8, y);
        ctx.quadraticCurveTo(x + 1, y + 1, x, y + h);
        ctx.quadraticCurveTo(x - 1, y + 1, x - h * .8, y);
        ctx.quadraticCurveTo(x - 1, y - 1, x, y - h);
        ctx.fill();
      }
    }
  }
  for (const x of [80, 336]) {
    ctx.fillStyle = '#18212a';
    ctx.beginPath();
    ctx.arc(x, 128, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ornament ? '#edbe66' : '#fff5d9';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fff5d9';
    ctx.font = 'bold 49px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(racer.symbol + 1), x, 129);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function pickMarker() {
  const canvas = document.createElement('canvas');
  canvas.width = 80;
  canvas.height = 48;
  const c = canvas.getContext('2d')!;
  c.beginPath();
  c.moveTo(16, 9); c.lineTo(64, 9); c.lineTo(40, 37); c.closePath();
  c.fillStyle = '#fff7da'; c.strokeStyle = '#202923'; c.lineWidth = 6;
  c.stroke(); c.fill();
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false, toneMapped: false }));
}

/** The moving parts that depend on the pack instead of just the race clock. */
export interface BroadcastDrive extends Partial<Pick<RaceSimulation, 'tiltHits' | 'timberTilt'>> {
  wireworks?: {
    height(alpha: number): number;
    charge(alpha: number): number;
    barrier(alpha: number): number;
    tickets?: readonly { trip: number; id: number }[];
  };
}

export class RaceBroadcast {
  private renderer: THREE.WebGLRenderer;
  private studioLighting?: THREE.WebGLRenderTarget;
  private sun = new THREE.DirectionalLight('#ffecd1', 2.3);
  private hemisphere = new THREE.HemisphereLight('#fff7e4', '#918878', .9);
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, .5, 450);
  private chase = new ChaseCamera();
  private chaseRect?: DOMRect;
  private mainScale = 1;
  private focus = new THREE.Vector3();
  private eyes = new THREE.Vector3();
  private positionGoal = new THREE.Vector3();
  private focusGoal = new THREE.Vector3();
  private previousFocusGoal = new THREE.Vector3();
  private displayDistances: number[] = [];
  private q = new THREE.Quaternion();
  private ballShape: THREE.SphereGeometry;
  private balls: THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>[] = [];
  private marker = pickMarker();
  private favorite = -1;
  private gate = new THREE.Group();
  private scenery?: CourseScenery;
  private trails?: ReturnType<typeof createKeplerTrails>;
  private fanView?: { focus: THREE.Vector3; bounds: THREE.Vector3[] };
  private setContacts!: ReturnType<typeof marbleContacts>;
  private previewCenter = new THREE.Vector3();
  private sightLine = new THREE.Vector3();
  private relative = new THREE.Vector3();
  private gateRaised = false;
  private mode: 'preview' | 'grid' | 'race' | 'replay' | 'podium' = 'preview';
  private shot = -1;
  private previousCut = -10;
  private featureShot = '';
  private sceneryCue = 0;
  private sectionAnchors: THREE.Vector3[] = [];
  private fixedFrames: THREE.Vector3[][] = [];
  private viewSize = new THREE.Vector2();

  constructor(private canvas: HTMLCanvasElement, private track: CourseTrack,
    private inset: { frame: HTMLElement; show(ids: readonly number[]): void }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const touchScreen = window.matchMedia('(pointer: coarse)').matches;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchScreen ? 1.5 : 1.8));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.lightStudio();
    // Three.js rebuilds the renderer on restore. Re-bake the GPU-only reflection map afterwards.
    canvas.addEventListener('webglcontextrestored', () => this.lightStudio());

    this.scene.add(this.hemisphere);
    const sun = this.sun;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(touchScreen ? 1024 : 2048);
    sun.shadow.normalBias = touchScreen ? .035 : .022;
    sun.shadow.bias = -.00026;
    this.scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight('#d2e9ff', 0.35);
    fill.position.set(14, 8, 16);
    this.scene.add(fill);

    this.ballShape = new THREE.SphereGeometry(1, touchScreen ? 40 : 52, touchScreen ? 28 : 36);
    this.marker.renderOrder = 5;
    this.marker.scale.set(0.52, 0.31, 1);
    this.scene.add(this.marker);
    this.setCourse(track);
    this.resize();
  }

  private lightStudio() {
    this.studioLighting?.dispose();
    const environment = new RoomEnvironment();
    // Dark studio floor and a long softbox give the curved lacquer a clear
    // silhouette and a continuous highlight as it rolls under the lights.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), new THREE.MeshBasicMaterial({ color: '#272939' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 2.8;
    const softbox = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.4),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 9, 10) }));
    softbox.position.set(0, 6, 9);
    softbox.lookAt(0, 3.5, 0);
    environment.add(floor, softbox);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.studioLighting = pmrem.fromScene(environment, 0.018);
    this.scene.environment = this.studioLighting.texture;
    environment.dispose();
    pmrem.dispose();
  }

  setCourse(track: CourseTrack) {
    if (this.scenery) {
      this.scene.remove(this.scenery);
      disposeScenery(this.scenery);
    }
    this.track = track;
    const theme = settings[track.id];
    // Reset the light when leaving the moving Kepler rig. The Crux terraces
    // require both a wider shadow frustum and more distance to the light.
    this.sun.target.position.set(0, 0, 0);
    this.sun.position.copy(sunOffset);
    this.fitShadows(track.id === 'crux' ? 175 : 40);
    if (this.scene.background instanceof THREE.Texture) this.scene.background.dispose();
    const christmas = track.id === 'santa';
    const night = christmas || track.id === 'mail' || track.id === 'cyber';
    this.scene.environmentIntensity = track.id === 'spectral' || night ? .35 : .48;
    this.hemisphere.color.set(night ? '#9dbfe9' : '#fff7e4');
    this.hemisphere.groundColor.set(night ? '#4c546b' : '#786e68');
    const cool = track.id === 'spectral' || track.id === 'tilt' || track.id === 'cyber' || track.id === 'mail';
    this.sun.color.set(cool ? '#e7efff' : christmas ? '#ffdec0' : '#ffecd1');
    this.sun.intensity = christmas ? .88 : cool ? 1.55 : 2.3;
    this.scene.background = new THREE.Color(theme.sky);
    this.scene.fog = new THREE.FogExp2(theme.fog, theme.haze);
    const redraw = () => {
      if (this.track === track && (this.mode === 'preview' || this.mode === 'podium')) this.renderer.render(this.scene, this.camera);
    };
    if (track.id === 'kepler') {
      const sky = new THREE.TextureLoader().load(keplerNebula, redraw);
      sky.mapping = THREE.EquirectangularReflectionMapping;
      sky.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = sky;
    }
    this.scenery = createCourseScenery(track, redraw);
    if (track.id === 'kepler') this.scenery.add(keplerStars(this.renderer.getPixelRatio()));
    this.trails = track.id === 'kepler' ? createKeplerTrails(this.scenery, track) : undefined;
    this.fanView = undefined;
    if (track.id === 'spectral') {
      const { center } = spectralFanFrame(track);
      const nearRim = track.sample(spectralFan.centerS, -track.halfWidth);
      const farHub = new THREE.Vector3(center.x + center.rx * spectralFan.hubRadius,
        center.y + spectralFan.hubHeight, center.z + center.rz * spectralFan.hubRadius);
      this.fanView = {
        focus: new THREE.Vector3().copy(center).lerp(nearRim, .35),
        bounds: [track.sample(spectralFan.startS - .5), track.sample(spectralFan.endS + .5), nearRim, farHub]
          .map(p => new THREE.Vector3(p.x, p.y + track.radius, p.z)),
      };
    }
    this.setContacts = marbleContacts(this.scenery, track);
    this.scene.add(this.scenery);
    this.gate = new THREE.Group();
    const shaft = track.id === 'spectral';
    const stopShape = shaft ? new THREE.BoxGeometry(.92, .13, track.laneWidth * .79)
      : new THREE.BoxGeometry(0.13, 0.42, track.laneWidth * 0.65);
    const stopFinish = new THREE.MeshStandardMaterial({ color: shaft ? '#354661' : '#d79c32', roughness: 0.35, metalness: 0.42 });
    for (let lane = 0; lane < track.laneCount; lane++) {
      const at = track.sample(track.startS + track.radius + 0.08, (lane - (track.laneCount - 1) / 2) * track.laneWidth);
      const stop = new THREE.Mesh(stopShape, stopFinish);
      stop.position.set(at.x + (shaft ? .37 : 0), at.y + (shaft ? .005 : .17), at.z);
      stop.rotation.y = -Math.atan2(at.tz, at.tx);
      stop.castShadow = true;
      this.gate.add(stop);
    }
    this.scenery.add(this.gate);
    this.sectionAnchors = track.sections.map(section => {
      const p = track.sample((section.start + section.end) * 0.5);
      return new THREE.Vector3(p.x, p.y, p.z);
    });
    this.fixedFrames = track.sections.map((section, index) => {
      const edges: THREE.Vector3[] = [];
      if (shots[track.id][index].fixed) {
        for (let s = section.start - 2; s <= section.end + 2; s += 1) {
          for (const lateral of [-track.halfWidth, track.halfWidth]) {
            const p = track.sample(s, lateral);
            edges.push(new THREE.Vector3(p.x, p.y + track.radius, p.z));
          }
        }
      }
      return edges;
    });
    const bounds = new THREE.Box3();
    for (let s = 0; s < track.length + 1; s += 1) {
      for (const edge of [-track.halfWidth, track.halfWidth]) {
        const p = track.sample(s, edge);
        bounds.expandByPoint(new THREE.Vector3(p.x, p.y, p.z));
      }
    }
    bounds.getCenter(this.previewCenter);
    this.previewCenter.y *= 0.78;
    this.preview();
    // The first cut out of the shaft reveals glass and coils outside the grid camera.
    // Submit their shaders while the course is on the setup screen.
    if (track.id === 'spectral') this.renderer.compile(this.scenery, this.camera, this.scene);
  }

  resize() {
    this.chaseRect = undefined;
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    if (w !== this.viewSize.x || h !== this.viewSize.y) this.renderer.setSize(w, h, false);
    this.viewSize.set(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.mode === 'preview') this.preview();
    else if (this.mode === 'grid') this.grid();
  }

  private snap() {
    // An overview can sit hundreds of units back. Keep the depth buffer
    // precise enough to separate painted lines from the deck at that range.
    if (this.mode === 'preview' || this.mode === 'grid') {
      const distance = this.positionGoal.distanceTo(this.focusGoal);
      this.camera.near = this.mode === 'preview' ? distance * .05 : .5;
      this.camera.far = Math.max(450, distance + 220);
      this.camera.updateProjectionMatrix();
    }
    this.eyes.copy(this.positionGoal);
    this.focus.copy(this.focusGoal);
    this.camera.position.copy(this.eyes);
    this.camera.lookAt(this.focus);
  }

  private fitShadows(extent: number) {
    const camera = this.sun.shadow.camera;
    if (camera.right === extent) return;
    Object.assign(camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: extent * 2.5 });
    camera.updateProjectionMatrix();
  }

  preview() {
    this.mode = 'preview';
    this.sceneryCue = 0;
    if (this.track.id === 'crux') {
      this.fitShadows(175);
      // The overview camera sits hundreds of units outside the cutaway hall.
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = .00065;
    }
    this.gateRaised = false;
    this.marker.visible = false;
    if (this.track.id === 'wireworks') {
      const p = this.track.sample(wireworks.liftStart + 2);
      this.focusGoal.set(p.x, p.y - .5, p.z);
      const [along, up, side] = settings.wireworks.preview;
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(along * p.tx + side * p.rx, up,
        along * p.tz + side * p.rz).multiplyScalar(Math.max(1, .95 / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'frostline' && this.canvas.clientHeight < 360) {
      // Keep both curling houses above the title on the compact setup screen.
      this.focusGoal.copy(this.sectionAnchors[5]);
      this.focusGoal.y -= 2.4;
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(5, 11, 14));
      this.snap();
      return;
    }
    if (this.track.id === 'breakfast') {
      const stack = this.track.sample(this.track.sections[2].start);
      this.focusGoal.set(stack.x, stack.y - 1.8, stack.z + 16);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(...settings.breakfast.preview)
        .multiplyScalar(Math.max(1, .83 / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'tilt') {
      const alley = this.track.sections[1];
      const p = this.track.sample((alley.start + alley.end) / 2);
      this.focusGoal.set(p.x + 2.1, p.y + 1.9, p.z - .3);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(...settings.tilt.preview).multiplyScalar(Math.max(1.1, 1.23 / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'cyber' || this.track.id === 'mail') {
      const mail = this.track.id === 'mail';
      const p = mail ? this.track.sample(2, -1.8) : this.track.sample(skyCabs[0].s + 1.5);
      this.focusGoal.set(p.x, p.y + (mail ? .1 : 1.1), p.z);
      const [along, up, side] = settings[this.track.id].preview;
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(along * p.tx + side * p.rx, up,
        along * p.tz + side * p.rz).multiplyScalar(Math.max(1, (mail ? 1.27 : .83) / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'motorway') {
      const street = this.track.sections[4];
      const p = this.track.sample(street.start + 12);
      const [along, up, side] = settings.motorway.preview;
      this.focusGoal.set(p.x, p.y + .2, p.z);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(along * p.tx + side * p.rx, up,
        along * p.tz + side * p.rz).multiplyScalar(Math.max(1, .95 / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'santa') {
      // Look down the two workshop straights with the village tree framed by its banked turn.
      const turn = this.track.sections[2];
      const entry = this.track.sample(turn.start), exit = this.track.sample(turn.end);
      this.focusGoal.set((entry.x + exit.x) / 2 - 14, (entry.y + exit.y) / 2 + 1, (entry.z + exit.z) / 2 + 1);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(...settings.santa.preview).multiplyScalar(Math.max(1, 1.2 / this.camera.aspect)));
      this.snap();
      return;
    }
    if (this.track.id === 'spectral') {
      const lip = this.track.sample(this.track.startS);
      this.focusGoal.set(lip.x + 4.4, lip.y - 15.4, lip.z);
      this.positionGoal.copy(this.focusGoal).add(
        new THREE.Vector3(49, 23, 43).multiplyScalar(Math.max(1, 1.1 / this.camera.aspect)));
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = .0016;
      this.snap();
      return;
    }
    this.focusGoal.copy(this.previewCenter);
    const direction = new THREE.Vector3(...settings[this.track.id].preview).normalize();
    // Fit the actual curved raceway, allowing the studio floor to extend beyond the frame.
    this.camera.position.copy(this.focusGoal).add(direction);
    this.camera.lookAt(this.focusGoal);
    this.camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    let distance = 1;
    for (let s = 0; s <= this.track.length + 1; s += 2) {
      for (const l of [-this.track.halfWidth - 0.45, this.track.halfWidth + 0.45]) {
        const p = this.track.sample(s, l);
        for (const y of [0, p.y + 1.3]) {
          const v = new THREE.Vector3(p.x, y, p.z).sub(this.focusGoal);
          const extent = Math.max(Math.abs(v.dot(right)) / this.camera.aspect, Math.abs(v.dot(up)));
          distance = Math.max(distance, v.dot(direction) + 1.07 * extent / tan);
        }
      }
    }
    if (this.track.id === 'kepler' && this.canvas.clientHeight < 360) {
      this.focusGoal.addScaledVector(up, -distance * tan * .14);
    }
    if (this.track.id === 'frostline') this.focusGoal.addScaledVector(up, -distance * tan * .09);
    this.positionGoal.copy(this.focusGoal).addScaledVector(direction, distance);
    this.snap();
  }

  entrants(racers: Racer[]) {
    this.trails?.reset(racers.map(racer => racer.color));
    for (const mesh of this.balls) {
      this.scene.remove(mesh);
      mesh.material.map?.dispose(); mesh.material.dispose();
    }
    this.favorite = racers.findIndex(r => r.marked);
    this.balls = racers.map((racer, index) => {
      const spectral = this.track.id === 'spectral';
      const afterglow = this.track.id === 'afterglow';
      const ornament = this.track.id === 'santa';
      const paint = spectral ? spectralPaint(racer) : marblePaint(racer, ornament);
      const group = new THREE.Mesh(this.ballShape,
        new THREE.MeshPhysicalMaterial({ map: paint, emissiveMap: spectral || afterglow ? paint : null,
          emissive: spectral || afterglow ? '#ffffff' : '#000000', emissiveIntensity: afterglow ? .27 : .37,
          roughness: ornament ? .14 : .22, metalness: ornament ? .34 : .19, clearcoat: 1, clearcoatRoughness: .12 }));
      group.castShadow = true;
      group.scale.setScalar(this.track.radius);
      const slot = Math.floor((this.track.laneCount - racers.length) / 2) + index;
      const p = this.track.sample(this.track.startS, (slot - (this.track.laneCount - 1) / 2) * this.track.laneWidth);
      const normal = spectral ? spectralOffset(this.track.startS) : { x: 0, y: 1 };
      group.position.set(p.x + normal.x * this.track.radius, p.y + normal.y * this.track.radius, p.z);
      group.rotation.set(0.35, index * 0.6, 0.16);
      this.scene.add(group);
      return group;
    });
    this.setContacts(racers, this.balls);
  }

  grid() {
    this.chase.reset();
    this.mainScale = 1;
    if (this.track.id === 'crux') {
      this.fitShadows(38);
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = settings.crux.haze;
    }
    if (this.track.id === 'spectral' && this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = settings.spectral.haze;
    this.mode = 'grid'; this.shot = -1; this.previousCut = -10; this.featureShot = '';
    this.gateRaised = false;
    const p = this.track.sample(this.track.startS);
    this.focusGoal.set(p.x + 0.4 * p.tx, p.y + 0.45, p.z + 0.4 * p.tz);
    const k = Math.max(1, 1.4 / this.camera.aspect);
    this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(7.2 * p.tx - 8 * p.rx, 5.4, 7.2 * p.tz - 8 * p.rz).multiplyScalar(k));
    if (this.track.id === 'mail' || this.track.id === 'cyber') {
      this.focusGoal.y += .8;
      const side = this.track.id === 'mail' ? 4.9 : -3.7;
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(11 * p.tx + side * p.rx, 5.6, 11 * p.tz + side * p.rz)
        .multiplyScalar(Math.max(1, 1.21 / this.camera.aspect)));
    }
    if (this.track.id === 'tilt' || this.track.id === 'breakfast') {
      this.focusGoal.set(p.x, p.y + 1.65, p.z);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(11, 5.7, -5.7).multiplyScalar(k));
    }
    if (this.track.id === 'santa') {
      this.focusGoal.set(p.x, p.y + 1.45, p.z);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(12.4 * p.tx - 4.7 * p.rx, 3.7, 12.4 * p.tz - 4.7 * p.rz).multiplyScalar(k));
    }
    if (this.track.id === 'spectral') {
      // Looking over the edge during the countdown reveals the vertical light lanes and the scoop below.
      this.focusGoal.set(p.x + .78, p.y - .70, p.z);
      this.positionGoal.copy(this.focusGoal).add(new THREE.Vector3(6.1, 12.8, .69).multiplyScalar(k));
    }
    this.snap();
  }

  setHeatSeed(seed: number) {
    this.sceneryCue = this.track.id === 'wireworks' ? wireworksCue(seed)
      : this.track.id === 'afterglow' ? afterglowCue(seed) : this.track.id === 'santa' ? santaCue(seed)
      : this.track.id === 'motorway' ? motorwayCue(seed) : this.track.id === 'frostline' ? frostlineCue(seed)
      : this.track.id === 'mail' ? mailCue(seed) : this.track.id === 'cyber' ? cyberCue(seed)
      : this.track.id === 'tilt' ? tiltCue(seed) : this.track.id === 'breakfast' ? breakfastCue(seed) : 0;
  }
  race() { this.mode = 'race'; this.gateRaised = true; }
  replay() {
    this.mode = 'replay';
    this.chase.reset();
    this.inset.show([]);
    this.trails?.reset([]);
  }
  podium() {
    if (this.mode === 'replay') {
      this.trails?.reset([]);
      this.camera.near = .5;
      this.camera.updateProjectionMatrix();
      this.podiumShot();
      this.snap();
    }
    this.mode = 'podium';
  }

  get isFinishLineView() {
    return this.mode === 'race' && (this.featureShot === 'finish-line' || this.featureShot === 'photo-finish');
  }

  update(marbles: MarbleState[], alpha: number, dt: number, elapsed: number,
    gates?: readonly RaceCheckpoint[], contenderIds?: readonly number[], heat?: BroadcastDrive, highlight?: Highlight) {
    const displayTime = this.mode === 'race' || this.mode === 'replay' ? Math.max(0, elapsed - (1 - alpha) * FIXED_DT) : elapsed;
    this.scenery?.updateStations?.(gates, displayTime);
    this.scenery?.updateTilt?.(heat?.tiltHits ?? [], displayTime);
    this.scenery?.updateTimber?.(heat?.timberTilt?.(alpha) ?? 0);
    const lift = heat?.wireworks, liftHeight = lift?.height(alpha) ?? 0;
    this.scenery?.updateLift?.(liftHeight, lift?.charge(alpha) ?? 0, lift?.barrier(alpha) ?? 0);
    this.scenery?.setRaceTime?.(displayTime + this.sceneryCue);
    for (const marble of marbles) {
      const mesh = this.balls[marble.id];
      this.displayDistances[marble.id] = THREE.MathUtils.lerp(marble.previousDistance, marble.distance, alpha);
      mesh.visible = true;
      mesh.position.set(marble.previousPosition.x, marble.previousPosition.y, marble.previousPosition.z)
        .lerp(marble.position, alpha);
      mesh.quaternion.copy(marble.previousRotation).slerp(this.q.copy(marble.rotation), alpha);
    }
    this.marker.visible = this.favorite >= 0 && !marbles[this.favorite]?.cutAt && (this.mode === 'race' || this.mode === 'grid');
    if (this.balls[this.favorite]) {
      this.marker.position.copy(this.balls[this.favorite].position);
      this.marker.position.y += this.track.radius * 2.5;
    }
    let pack: MarbleState[] | undefined;
    if (this.mode === 'race') {
      const secondLoad = lift?.tickets?.some(t => t.trip === 1 && this.displayDistances[t.id] < wireworks.liftEnd);
      pack = this.racingShot(marbles, elapsed, secondLoad ? liftHeight : undefined, gates, contenderIds);
    } else if (this.mode === 'replay' && highlight) {
      this.replayShot(highlight, displayTime);
    } else if (this.mode === 'podium') {
      this.podiumShot();
    }
    if (this.mode === 'race' || this.mode === 'replay') {
      this.trails?.update(marbles, this.balls, displayTime);
    }
    if (this.track.id === 'spectral') {
      this.gate.position.x = THREE.MathUtils.damp(this.gate.position.x, this.gateRaised ? -1.04 : 0, 24, dt);
    } else this.gate.position.y = THREE.MathUtils.damp(this.gate.position.y, this.gateRaised ? -0.55 : 0, 12, dt);
    // Replay shots already track the interpolated bodies. A cut can span the entire course.
    const smooth = this.mode === 'replay' ? 1 : 1 - Math.exp(-dt * 5);
    this.eyes.lerp(this.positionGoal, smooth); this.focus.lerp(this.focusGoal, smooth);
    this.camera.position.copy(this.eyes); this.camera.lookAt(this.focus);
    if (this.track.id === 'crux' && this.mode === 'preview') {
      this.sun.target.position.copy(this.previewCenter);
      this.sun.position.copy(sunOffset).multiplyScalar(5).add(this.previewCenter);
    } else if (this.track.id === 'wireworks' || this.track.id === 'timber'
        || this.track.id === 'kepler' || this.track.id === 'crux' || this.track.id === 'spectral' || this.track.id === 'afterglow' || this.track.id === 'santa' || this.track.id === 'motorway'
        || this.track.id === 'tilt' || this.track.id === 'breakfast' || this.track.id === 'mail' || this.track.id === 'cyber') {
      // Move in whole shadow-map texels along the light's axes. Otherwise
      // shadows on static railings crawl as the camera tracks the pack.
      const texel = 2 * this.sun.shadow.camera.right / this.sun.shadow.mapSize.x;
      const target = this.sun.target.position.copy(this.focus);
      for (const axis of [shadowRight, shadowUp]) {
        const offset = this.focus.dot(axis);
        target.addScaledVector(axis, Math.round(offset / texel) * texel - offset);
      }
      this.sun.position.copy(sunOffset).add(target);
    }
    let inset: DOMRect | undefined;
    if (this.mode === 'race') {
      this.camera.updateMatrixWorld();
      const subjects = this.chase.update(this.track, this.camera, marbles, this.balls, this.displayDistances, dt);
      this.inset.show(subjects);
      if (subjects.length) inset = this.chaseRect ??= this.inset.frame.getBoundingClientRect();
      if (inset || this.mainScale < 1) this.keepPackClear(pack, inset, dt);
    }
    if (this.track.id === 'mail' && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = Math.min(settings.mail.haze, .22 / this.focus.distanceTo(this.eyes));
    }
    this.scenery?.frameCamera?.(this.camera);
    this.renderer.render(this.scene, this.camera);
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
    if (inset) this.renderChase(inset);
  }

  private podiumShot() {
    const end = this.track.sample(this.track.finishS + 1.9);
    this.focusGoal.set(end.x, end.y + 0.35, end.z);
    const upstream = this.track.id === 'tilt' || this.track.id === 'breakfast';
    if (upstream) this.focusGoal.y += 1;
    const view = upstream ? new THREE.Vector3(12, 6.4, 3) : new THREE.Vector3(5.8, 5.2, 8);
    this.positionGoal.copy(this.focusGoal).add(view.multiplyScalar(Math.max(1, 1.05 / this.camera.aspect)));
  }

  private replayShot({ kind, id, other, time, start, obstacle }: Highlight, now: number) {
    const { track, camera, focusGoal: focus, sightLine } = this;
    const subjects = [this.balls[id].position];
    focus.copy(subjects[0]);
    if (other !== undefined) {
      subjects.push(this.balls[other].position);
      focus.lerp(subjects[1], .5);
    }
    const s = this.displayDistances[id];
    const p = track.sample(kind === 'photo' ? track.finishS : s);
    const section = track.sections.find(section => s < section.end);
    const lateral = (focus.x - p.x) * p.rx + (focus.z - p.z) * p.rz;
    const portrait = camera.aspect < .8;
    // Aim back across the lane from inside the near guard. Give a pass enough
    // elevation to see both marbles when they run shoulder to shoulder.
    const side = track.id === 'timber' ? .2 - .9 * THREE.MathUtils.smoothstep(lateral / track.halfWidth, -.9, .35)
      : .67 - THREE.MathUtils.smoothstep(lateral, 0, track.halfWidth);
    let forward = -1, up = 1, across = side, distance = 4.8;
    if (kind === 'photo') {
      // Judge the noses from directly across the stripe. The near plane sits
      // below the overhead gantry so neither its sign nor a rail covers the line.
      forward = 0; up = 1; across = .035;
      const approach = (focus.x - p.x) * p.tx + (focus.z - p.z) * p.tz;
      const hold = THREE.MathUtils.clamp(approach, -.8, .8);
      focus.x -= p.tx * hold;
      focus.z -= p.tz * hold;
    } else if (kind === 'elimination') {
      forward = 1; up = 1.8; across = portrait ? -.2 : -.85;
      distance = 6;
    } else if (obstacle === 'fan' || (track.id === 'spectral' && s > spectralFan.startS - 3 && s < spectralFan.endS + 3)) {
      // The carousel's tall moving blades hide their own riders from the side.
      forward = spectralFan.grade; up = 1; across = 0; distance = 9;
    } else if (section?.name === 'Mono Bridge' || section?.name === 'Ecliptic Underpass') {
      forward = 1; up = .28; across = 0;
    } else if (kind === 'jump') {
      // Move from the side of the launch to a rear three-quarter landing view.
      const flight = THREE.MathUtils.smoothstep(now, start ?? time - 1, time);
      const shoulder = THREE.MathUtils.smoothstep(lateral, 0, track.halfWidth);
      forward = (portrait ? -.35 : .2 - .7 * shoulder) - flight;
      across = 1 - shoulder; up = .57 + .25 * flight; distance = 7;
    } else if (kind === 'collision') {
      // Drop down onto the ice behind the racer, then rise with the rebound.
      const rise = THREE.MathUtils.smoothstep(now - time, 0, .8);
      up = (obstacle === 'stone' ? .38 : .68) + .52 * rise;
      distance = (portrait && obstacle ? 9 : 4.2) + rise;
      focus.x += p.tx * .3; focus.z += p.tz * .3;
    } else if (kind === 'comeback' && other === undefined) {
      // Look past the eventual winner at the racers they have to catch.
      focus.x += p.tx * 1.3; focus.z += p.tz * 1.3;
      distance = 8;
    }
    sightLine.set(forward * p.tx + across * p.rx, up, forward * p.tz + across * p.rz).normalize();
    const { x: w, y: h } = this.viewSize;
    // Leave the lower third free for the replay controls, including a pair
    // running on opposite sides of the deck in the overhead photo.
    const fit = fitDistance(camera, focus, sightLine, subjects, track.radius * 1.2, distance, h < 500 ? 1.65 : 1.4);
    this.positionGoal.copy(focus).addScaledVector(sightLine, fit);
    camera.near = kind === 'photo' ? fit - 1 : .5;
    camera.setViewOffset(w, h, 0, h * .06, w, h);
  }

  private keepPackClear(pack: MarbleState[] | undefined, inset: DOMRect | undefined, dt: number) {
    // Expand the shot toward the lower right only when a lead marble would pass behind the inset.
    // Scale about the upper left, so the whole original picture stays in view.
    const { x: w, y: h } = this.viewSize;
    let scale = 1;
    if (inset && pack) {
      const focal = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
      for (const m of pack) {
        const p = this.relative.copy(this.balls[m.id].position).applyMatrix4(this.camera.matrixWorldInverse);
        if (p.z >= -this.track.radius) continue;
        const pixels = focal / -p.z;
        const x = w / 2 + (p.x + this.track.radius) * pixels;
        const y = h / 2 + (this.track.radius - p.y) * pixels;
        if (x > 0 && y > 0) scale = Math.min(scale, Math.max((inset.left - 8) / x, (inset.top - 8) / y));
      }
    }
    this.mainScale = Math.min(scale, THREE.MathUtils.damp(this.mainScale, scale, 4, dt));
    if (this.mainScale > .999) this.mainScale = 1;
    else this.camera.setViewOffset(w, h, 0, 0, w / this.mainScale, h / this.mainScale);
  }

  private renderChase(rect: DOMRect) {
    const { renderer, viewSize } = this;
    const camera = this.chase.camera;
    const height = rect.width / camera.aspect;
    const bottom = viewSize.y - rect.bottom;
    renderer.setViewport(rect.left, bottom, rect.width, height);
    renderer.setScissor(rect.left, bottom, rect.width, height);
    renderer.setScissorTest(true);
    // Both cameras see the same tick. Reuse the main pass's shadow map.
    renderer.shadowMap.autoUpdate = false;
    try {
      this.scenery?.frameCamera?.(camera);
      renderer.render(this.scene, camera);
    } finally {
      renderer.shadowMap.autoUpdate = true;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, viewSize.x, viewSize.y);
    }
  }

  private racingShot(marbles: MarbleState[], elapsed: number, springHeight?: number, gates?: readonly RaceCheckpoint[], contenderIds?: readonly number[]) {
    const distances = this.displayDistances;
    // Keep both sides of a close crossing in frame while the contenders roll over the stripe.
    const finishGroup = this.isFinishLineView ? contenderIds : undefined;
    const racers = marbles.filter(marble => marble.cutAt === undefined
      && (finishGroup?.length ? finishGroup.includes(marble.id) : marble.finishTime === null));
    racers.sort((a, b) => distances[b.id] - distances[a.id]);
    if (!racers.length) return;
    const lead = distances[racers[0].id];
    const pack = racers.filter(m => lead - distances[m.id] < PACK_LENGTH);
    const tail = distances[pack[pack.length - 1].id];
    const center = (lead + tail) / 2;
    const spread = lead - tail;
    const p = this.track.sample(center + 0.75);
    const coverage = shots[this.track.id];
    const id = this.track.sections.findIndex((section, i) => lead < section.end + (coverage[i].holdPastEnd ?? 0));
    const finish = lead >= this.track.finishS - (settings[this.track.id].finishApproach ?? 8);
    const finishShot = this.track.sections.length;
    const next = finish ? finishShot : Math.max(0, id);
    const old = this.shot;
    if (next !== old && (elapsed - this.previousCut > 2.4 || finish || old === finishShot)) {
      this.shot = next; this.previousCut = elapsed;
    }
    const opening = this.track.id === 'spectral' && (this.shot === 0 || this.shot === 1);
    this.previousFocusGoal.copy(this.focusGoal);
    this.focusGoal.set(p.x, p.y + 0.42, p.z);
    let offset: Offset;
    let feature = '';
    let featureFrame: THREE.Vector3[] | undefined;
    const cityOrYard = this.track.id === 'cyber' || this.track.id === 'mail';
    // Cut to the downstream camera as the leader passes under the sign.
    const cutApproach = cityOrYard ? 2.4 : 4.5;
    const funnel = cityOrYard && gates?.find(g => g.cut && g.phase === 'ready'
      && lead >= g.entryS && lead < g.s - cutApproach);
    const station = gates?.find(g => g.cut && (g.phase === 'loading'
      || (g.phase === 'ready' && lead >= g.s - cutApproach && lead <= g.s + checkpointRack.seatOffset + 1)
      || (g.releasedAt !== null && elapsed - g.releasedAt < 1.1)));
    const jumps = this.track.id === 'crux' ? cruxJumps : this.track.id === 'motorway' ? motorwayJumps : undefined;
    const jump = jumps?.find(j => lead >= j.rampStart - 2 && lead <= j.catchEnd);
    const board = this.track.id === 'crux' && cruxObstacleBoards.find(b => lead >= b.start - 2 && center <= b.end + 1.3);
    const split = this.track.id === 'spectral' && gates?.find(g => !g.cut && lead >= g.entryS - 9 && lead <= g.entryS + 4.8);
    const fanRiders = this.fanView && lead >= spectralFan.startS - 3 && lead <= spectralFan.endS + spectralFan.runoutLength
      ? racers.filter(m => distances[m.id] >= spectralFan.startS - 3 && distances[m.id] <= spectralFan.endS + 2)
      : undefined;
    if (springHeight !== undefined && lead >= wireworks.liftEnd && lead < wireworks.sections[8].end
        && (this.featureShot === 'elevator' || this.featureShot === 'spring')) {
      // Follow the winding stroke and next launch from the queue. Rejoin the
      // leaders by the reverse banks even if more than one row is waiting.
      feature = 'spring';
      const a = this.track.sample(wireworks.liftStart + 1);
      const y = a.y + springHeight * wireworks.liftRise;
      const portrait = this.camera.aspect < .8;
      this.focusGoal.set(a.x, y - (portrait ? .35 : .95), a.z);
      const side = portrait ? 2 : 4.3;
      offset = [-9 * a.tx + side * a.rx, 3.7, -9 * a.tz + side * a.rz];
      featureFrame = [-3, 3].flatMap(l => {
        const edge = this.track.sample(wireworks.liftStart, l);
        return [new THREE.Vector3(edge.x, y - 2.2, edge.z), new THREE.Vector3(edge.x, y + 1, edge.z)];
      });
    } else if (this.track.id === 'wireworks' && lead >= wireworks.liftStart - (this.camera.aspect < .8 ? 3.7 : 5.4) && lead < wireworks.liftEnd) {
      // Include both landings and the waiting row for the whole trip.
      feature = 'elevator';
      const a = this.track.sample(wireworks.liftStart + 1);
      this.focusGoal.set(a.x, a.y + 2.3, a.z);
      const shot = coverage[7];
      const [along, up, side] = this.camera.aspect < .8 ? shot.portraitOffset! : shot.offset;
      offset = [along * a.tx + side * a.rx, up, along * a.tz + side * a.rz];
      featureFrame = [wireworks.liftStart - 3.8, wireworks.liftEnd + 1.4].flatMap(s => [-2.55, 2.55].map(l => {
        const edge = this.track.sample(s, l);
        return new THREE.Vector3(edge.x, edge.y + .5, edge.z);
      }));
    } else if (station) {
      feature = 'gate-' + station.number;
      // Hold on the cut line at the throat through the final crossing, then show the pocket and pads.
      const loading = station.divertedAt !== null && elapsed >= station.divertedAt + .45;
      feature += loading ? '-rack' : '-cut';
      const far = station.s + (loading ? checkpointRack.barOffset + .9 : 3.2);
      const near = station.s - (loading ? .9 : 3.2);
      const anchor = this.track.sample(loading ? station.s + 2.9 : station.s);
      this.focusGoal.set(anchor.x, anchor.y + .98, anchor.z);
      const portrait = this.camera.aspect < .8;
      // Look back from the release bar so the side branch crosses the screen.
      const [along, height, side] = loading ? [9.7, 9.1, portrait ? -.9 : -2.5]
        : cityOrYard ? [7.5, 11.5, -.65]
        : portrait && this.track.id === 'spectral' ? [10, 10, -.9] // Keep the tall safety rail clear of the cut line.
        : [portrait ? 7.4 : 9.7, 8.0, portrait ? -8.6 : -4.6];
      offset = [anchor.tx * along + anchor.rx * side, height, anchor.tz * along + anchor.rz * side];
      const half = loading ? this.track.halfWidth - .32 : checkpointRack.throatHalfWidth + 1.6;
      featureFrame = [near, far].flatMap(s => [-1, 1].map(side => {
        const p = this.track.sample(s, side * half);
        return new THREE.Vector3(p.x, p.y + .55, p.z);
      }));
      if (this.track.id === 'spectral') {
        const sign = this.track.sample(station.s, -this.track.halfWidth - spectralDial.shoulderOffset);
        const dial = new THREE.Vector3(sign.x, sign.y + spectralDial.height, sign.z);
        this.focusGoal.lerp(dial, .18);
        const across = new THREE.Vector3(offset[2], 0, -offset[0]).normalize();
        for (const side of [-1, 1]) featureFrame.push(dial.clone().addScaledVector(across, side * spectralDial.radius));
      }
    } else if (funnel) {
      // Sight straight down the taper so neither upper rail hides a marble.
      feature = 'inlet-' + funnel.number;
      offset = [-6 * p.tx, 11.2, -6 * p.tz];
    } else if (this.fanView && fanRiders?.length) {
      feature = 'fan-deck';
      // Hold the stationary mouths and the traveling pockets in one shot.
      // Looking back up the chute in portrait puts the long crossing up the screen.
      const line = this.track.sample(spectralFan.centerS);
      const portrait = this.camera.aspect < .8;
      const along = spectralFan.radius * (portrait ? .92 : .48);
      const side = spectralFan.radius * (portrait ? .08 : .65);
      offset = [along * line.tx + side * line.rx, spectralFan.radius * (portrait ? 2.25 : 2.40),
        along * line.tz + side * line.rz];
      this.focusGoal.copy(this.fanView.focus);
      featureFrame = [...this.fanView.bounds, ...fanRiders.map(m => this.balls[m.id].position)];
    } else if (split) {
      feature = split.name;
      const line = split.entryLine, sign = this.track.sample(split.entryS, -this.track.halfWidth - spectralDial.shoulderOffset);
      const dial = new THREE.Vector3(sign.x, sign.y + spectralDial.height, sign.z);
      this.focusGoal.lerp(dial, .24);
      offset = [-7.8 * line.tx + 7.2 * line.rx, 5.9, -7.8 * line.tz + 7.2 * line.rz];
      featureFrame = [...pack.map(m => this.balls[m.id].position),
        dial.clone().addScaledVector(this.camera.up, 1.6), dial.clone().addScaledVector(this.camera.up, -1.6)];
    } else if (jump) {
      feature = jump.name;
      // Track the airborne bodies rather than the interpolation surface through the gap.
      this.focusGoal.set(0, 0, 0);
      for (const marble of pack) this.focusGoal.add(this.balls[marble.id].position);
      this.focusGoal.divideScalar(pack.length);
      const lip = this.track.sample(jump.takeoff);
      const portrait = this.camera.aspect < .8;
      const side = (lip.rz < 0 ? -1 : 1) * (portrait ? 8.0 : 13.5);
      const forward = portrait ? 8.8 : 2.4;
      offset = [lip.tx * forward + lip.rx * side, portrait ? 5.9 : 4.5, lip.tz * forward + lip.rz * side];
      if (lead >= jump.takeoff - 3 && lead <= jump.landing + 6) {
        const receiver = this.track.sample(jump.landing + 1.3);
        const midpoint = this.relative.set((lip.x + receiver.x) / 2, (lip.y + receiver.y) / 2 + 1, (lip.z + receiver.z) / 2);
        this.focusGoal.lerp(midpoint, .38);
        featureFrame = [...pack.map(m => this.balls[m.id].position),
          new THREE.Vector3(lip.x, lip.y + .1, lip.z), new THREE.Vector3(receiver.x, receiver.y, receiver.z)];
        if (this.track.id === 'motorway') {
          const { point } = motorwayStuntVehicle(this.track, jump);
          const side = Math.sign(lip.rz || 1) * (portrait ? 12 : 15);
          const forward = portrait ? 9 : 7;
          offset = [forward * lip.tx + side * lip.rx, portrait ? 8.5 : 6.4, forward * lip.tz + side * lip.rz];
          const center = point(0, 0, 1.1);
          this.focusGoal.lerp(center, .45);
          featureFrame.push(point(-.98, -4.1, .28), point(.98, 4.1, .28), point(0, 0, 2.8));
        }
      }
    } else if (board) {
      feature = board.id;
      const [forward, height, side] = obstacleViews[board.id];
      offset = [forward * p.tx + side * p.rx, height, forward * p.tz + side * p.rz];
      const aim = this.track.sample(center + .8);
      this.focusGoal.set(aim.x, aim.y + .4, aim.z);
      // Frame the obstacle and the available routes even if the entire pack
      // banks to one side. Portrait uses the same shot with a wider lens fit.
      featureFrame = pack.map(m => this.balls[m.id].position);
      for (const lateral of [-1, 1]) {
        const edge = this.track.sample(center, lateral * (this.track.halfWidth - .3));
        featureFrame.push(new THREE.Vector3(edge.x, edge.y + .35, edge.z));
      }
    } else if (this.shot === finishShot) {
      const line = this.track.sample(this.track.finishS - 0.35);
      const lock = THREE.MathUtils.smoothstep(center, this.track.finishS - 7.5, this.track.finishS - 1.8);
      this.focusGoal.lerp(this.relative.set(line.x, line.y + 0.4, line.z), lock);
      if (finishGroup?.length) {
        feature = 'photo-finish';
        // Look downstream so the overhead sign appears beyond the approaching marbles.
        // Center the longer portrait sightline between the metal frames on Crux and Orrery.
        const portraitSide = this.track.id === 'crux' || this.track.id === 'orrery' ? .8 : 2.2;
        // Tall sprint guards can hide a finalist riding the outside lane.
        const side = this.track.id === 'afterglow' || this.track.id === 'timber' ? 0 : this.camera.aspect < .8 ? portraitSide : 4.5;
        offset = [-8.8 * line.tx + side * line.rx, 5.7, -8.8 * line.tz + side * line.rz];
      } else {
        feature = 'finish-line';
        if (this.track.id === 'frostline') {
          // Stay upstream so the bridge gantry leaves the stripe visible.
          offset = this.camera.aspect < .8 ? [7.5, 6.7, 4.7] : [4.8, 6.3, 9.5];
        } else if (this.track.id === 'timber') {
          offset = this.camera.aspect < .8 ? [-4.5, 8.5, -9] : [1.5, 8.5, -10.5];
        } else if (this.track.id === 'tilt' || this.track.id === 'breakfast') {
          offset = this.camera.aspect < .8 ? [9, 6.8, 1.3] : [6, 6.4, 8.5];
        } else if (this.track.id === 'mail' || this.track.id === 'cyber' || this.track.id === 'wireworks') {
          const side = this.camera.aspect < .8 ? 1.7 : 7.9;
          offset = [-6.4 * line.tx + side * line.rx, 7.5, -6.4 * line.tz + side * line.rz];
        } else if (this.track.id === 'spectral' || this.track.id === 'motorway') {
          offset = [-3.1 * line.tx + 8.8 * line.rx, 5.6, -3.1 * line.tz + 8.8 * line.rz];
        } else offset = [1.8 * line.tx, 5.5, 10.4];
      }
    } else {
      const shot = shots[this.track.id][Math.max(0, this.shot)];
      if (shot.fixed) this.focusGoal.copy(this.sectionAnchors[this.shot]);
      else if (shot.anchor) this.focusGoal.lerp(this.sectionAnchors[this.shot], shot.anchor);
      offset = this.camera.aspect < 0.8 && shot.portraitOffset ? shot.portraitOffset : shot.offset;
      // In a deep trough the whole field can be several units off center.
      if (shot.trackRelative || shot.followPack) {
        this.focusGoal.set(0, 0, 0);
        let totalWeight = 0;
        for (const marble of pack) {
          // A racer leaving the trailing edge of the fast launch pack gradually loses camera weight.
          const weight = opening ? 1 - THREE.MathUtils.smoothstep(lead - distances[marble.id], 6, PACK_LENGTH) : 1;
          this.focusGoal.addScaledVector(this.balls[marble.id].position, weight);
          totalWeight += weight;
        }
        this.focusGoal.divideScalar(totalWeight);
        this.focusGoal.y += shot.aimHeight ?? 0;
      }
      // Keep both routes in view even when every leader hugs one rail.
      if ((this.track.id === 'breakfast' && (this.shot === 3 || this.shot === 5))
          || (this.track.id === 'mail' && this.shot === 7)) {
        this.focusGoal.set(p.x, p.y + .5, p.z);
        featureFrame = pack.map(m => this.balls[m.id].position);
        for (const lateral of [-this.track.halfWidth, this.track.halfWidth]) {
          const edge = this.track.sample(center + .75, lateral);
          featureFrame.push(new THREE.Vector3(edge.x, edge.y + .6, edge.z));
        }
      }
      if (shot.trackRelative) {
        const [forward, up, side] = offset;
        offset = [forward * p.tx + side * p.rx, up, forward * p.tz + side * p.rz];
      }
    }
    this.sightLine.set(...offset);
    const fixedFrame = featureFrame ?? this.fixedFrames[this.shot];
    const fixed = fixedFrame?.length > 0;
    const zoom = fixed ? 1 : Math.max(1, 1.18 / this.camera.aspect) * (1 + spread * 0.043);
    const baseDistance = this.sightLine.length() * zoom;
    this.sightLine.normalize();
    // A fixed camera frames its entire section. Tracking cameras fit the lead pack.
    const subjects = fixed ? fixedFrame : pack.map(marble => this.balls[marble.id].position);
    const distance = fitDistance(this.camera, this.focusGoal, this.sightLine, subjects, this.track.radius, baseDistance);
    this.positionGoal.copy(this.focusGoal).addScaledVector(this.sightLine, distance);
    if ((old !== this.shot && old >= 0) || feature !== this.featureShot) this.snap();
    else if (feature === 'spring' || (opening && old === this.shot && !feature)) {
      // Match the carriage or falling pack vertically without damping the
      // translation. The viewing angle and zoom still ease into place.
      const travel = this.relative.subVectors(this.focusGoal, this.previousFocusGoal);
      this.eyes.add(travel);
      this.focus.add(travel);
    }
    this.featureShot = feature;
    return pack;
  }
}
