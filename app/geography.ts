export function project(longitude: number, latitude: number): [number, number] {
  return [(longitude + 125) * 40, (49.1 - latitude) * 59];
}
