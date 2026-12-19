export interface RealMapPin {
  id: string;
  lngLat: [number, number];
  n: number;
  color: string;
  label: string;
  state: 'done' | 'current' | 'upcoming';
}
export interface RealMapProps {
  pins: RealMapPin[];
  /** 지금 있는 곳 (없으면 null) */
  me: [number, number] | null;
  friend?: [number, number] | null;
}
