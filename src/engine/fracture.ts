import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { MaterialId, Shape, V3 } from '../model';

type Face = { points: Vector3[]; interior: boolean };
export interface Shard { center: V3; geometry: BufferGeometry; vertices: Float32Array; size: V3 }
const epsilon = .00001;

export function randomFrom(key: string) {
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

export function solidPoints(shape: Shape, [x,y,z]: V3): Vector3[] {
  const points: Vector3[] = [];
  if (shape === 'ramp') {
    return [[-1,-1,-1],[-1,-1,1],[1,-1,-1],[1,-1,1],[1,1,-1],[1,1,1]]
      .map(([a,b,c]) => new Vector3(a*x/2,b*y/2,c*z/2));
  }
  if (shape === 'cylinder' || shape === 'sphere' || shape === 'rock' || shape === 'module') {
    const random = randomFrom(shape);
    const sideCount = shape === 'module' ? 6 : shape === 'rock' ? 9 : 14;
    const rings = shape === 'cylinder' ? [[-1,1],[1,1]] : [[-1,.03],[-.67,.75],[0,1],[.68,.73],[1,.03]];
    for (const [height,radius] of rings) for (let index=0; index<sideCount; index++) {
      const angle = index * Math.PI * 2 / sideCount + height * .12;
      const rough = shape === 'rock' ? .79 + random()*.21 : 1;
      points.push(new Vector3(Math.cos(angle)*radius*x*.5*rough,height*y*.5,Math.sin(angle)*radius*z*.5*rough));
    }
    return points;
  }
  const bevel = Math.min(x,y,z)*.052;
  for (const a of [-1,1]) for (const b of [-1,1]) for (const c of [-1,1]) {
    points.push(new Vector3(a*x/2,b*(y/2-bevel),c*(z/2-bevel)));
    points.push(new Vector3(a*(x/2-bevel),b*y/2,c*(z/2-bevel)));
    points.push(new Vector3(a*(x/2-bevel),b*(y/2-bevel),c*z/2));
  }
  return points;
}

function addUnique(points: Vector3[], point: Vector3) {
  if (!points.some(p => p.distanceToSquared(point) < epsilon*epsilon)) points.push(point);
}

function clip(faces: Face[], normal: Vector3, distance: number) {
  const result: Face[] = [];
  const rim: Vector3[] = [];
  for (const face of faces) {
    const polygon: Vector3[] = [];
    for (let i=0; i<face.points.length; i++) {
      const a = face.points[i];
      const b = face.points[(i+1)%face.points.length];
      const da = normal.dot(a)-distance;
      const db = normal.dot(b)-distance;
      if (da <= epsilon) polygon.push(a);
      if ((da < -epsilon && db > epsilon) || (da > epsilon && db < -epsilon)) {
        const cut = a.clone().lerp(b, da/(da-db));
        polygon.push(cut);
        addUnique(rim, cut);
      } else if (Math.abs(da) <= epsilon) {
        addUnique(rim, a);
      }
    }
    if (polygon.length >= 3) result.push({points: polygon, interior: face.interior});
  }
  if (rim.length >= 3) {
    const center = new Vector3();
    for (const point of rim) center.add(point);
    center.divideScalar(rim.length);
    const u = new Vector3().crossVectors(Math.abs(normal.y)<.9 ? new Vector3(0,1,0) : new Vector3(1,0,0),normal).normalize();
    const v = new Vector3().crossVectors(normal,u);
    const angle = (p: Vector3) => Math.atan2(v.dot(p)-v.dot(center),u.dot(p)-u.dot(center));
    rim.sort((a,b) => angle(a)-angle(b));
    result.push({points: rim, interior: true});
  }
  return result;
}

function facesFromHull(points: Vector3[]) {
  const hull = new ConvexGeometry(points);
  const position = hull.getAttribute('position');
  const faces: Face[] = [];
  for (let i=0;i<position.count;i+=3) {
    faces.push({points:[0,1,2].map(j => new Vector3().fromBufferAttribute(position,i+j)),interior:false});
  }
  hull.dispose();
  return faces;
}

function meshFromFaces(faces: Face[], center: Vector3, size: V3, shape: Shape) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const geometry = new BufferGeometry();
  for (const interior of [false,true]) {
    const start = positions.length / 3;
    for (const face of faces.filter(f => f.interior === interior)) {
      const normal = face.points[1].clone().sub(face.points[0]).cross(face.points[2].clone().sub(face.points[0]));
      const [nx,ny,nz] = normal.toArray().map(Math.abs);
      for (let i=1;i+1<face.points.length;i++) {
        for (const p of [face.points[0],face.points[i],face.points[i+1]]) {
          positions.push(p.x-center.x,p.y-center.y,p.z-center.z);
          if (shape === 'brick' && !interior) {
            uvs.push((nx>nz&&nx>ny?p.z/size[2]:p.x/size[0])+.5,(ny>nx&&ny>nz?p.z/size[2]:p.y/size[1])+.5);
          } else if (nx > ny && nx > nz) uvs.push(p.z*.46+.24,p.y*.46+.46);
          else if (ny > nz) uvs.push(p.x*.46+.19,p.z*.46+.41);
          else uvs.push(p.x*.46+.09,p.y*.46+.28);
        }
      }
    }
    geometry.addGroup(start,positions.length/3-start,interior?1:0);
  }
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  geometry.setAttribute('uv1', new Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  return geometry;
}

const solids = new Map<string, BufferGeometry>();
export function solidGeometry(shape: Shape, size: V3) {
  const key = [shape,...size].join('|');
  const cached = solids.get(key);
  if (cached) return cached;
  const geometry = meshFromFaces(facesFromHull(solidPoints(shape,size)),new Vector3(),size,shape);
  solids.set(key,geometry);
  return geometry;
}

export function clearSolidCache() {
  for (const geometry of solids.values()) geometry.dispose();
  solids.clear();
}

export function fractureCells(source: string, shape: Shape, size: V3, material: MaterialId): Shard[] {
  const initial = facesFromHull(solidPoints(shape,size));
  const random = randomFrom(source);
  const count = material === 'glass' ? 9 : material === 'metal' ? 3 : material === 'wood' ? 6 : 7;
  const grain = new Vector3(material === 'wood' ? .26 : 1,1,material === 'glass' ? .78 : 1);
  const seeds = Array.from({length:count}, () => new Vector3(...size.map(n => n*(random()-.5)*.71) as V3));
  return seeds.flatMap((seed,index) => {
    let faces = initial;
    for (let other=0;other<count;other++) {
      if (index === other) continue;
      const normal = seeds[other].clone().sub(seed).multiply(grain).normalize();
      const distance = normal.dot(seed.clone().lerp(seeds[other],.5));
      faces = clip(faces,normal,distance);
    }
    const points: Vector3[] = [];
    for (const face of faces) for (const p of face.points) addUnique(points,p);
    if (points.length < 4) return [];
    const center = points.reduce((sum,p) => sum.add(p),new Vector3()).divideScalar(points.length);
    const extent = [0,1,2].map(axis => {
      const section = points.map(p => p.getComponent(axis));
      return Math.max(...section)-Math.min(...section);
    }) as V3;
    return [{
      center:center.toArray(), size:extent, geometry:meshFromFaces(faces,center,size,shape),
      vertices:new Float32Array(points.flatMap(p=>p.clone().sub(center).multiplyScalar(.965).toArray())),
    }];
  });
}
