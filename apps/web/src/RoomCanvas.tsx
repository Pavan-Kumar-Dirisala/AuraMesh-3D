import { solve, type Mode, type Speaker } from './MeshSpatialSolver';
/** 8 m x 8 m room seen from above; drag speakers */
export function RoomCanvas({ speakers, mode, move }: { speakers: Speaker[]; mode: Mode; move: (id: string, x: number, y: number) => void }) {
  const mix = solve(speakers, mode);
  return <svg viewBox="-4 -4 8 8" className="w-full touch-none rounded border border-teal-800" role="img" aria-label="Room layout">
    <rect x={-1.6} y={-3.9} width={3.2} height={0.2} fill="#dcecea" />
    <circle r={0.2} fill="#f2b84b" />
    {speakers.map(s => <g key={s.id} transform={`translate(${s.x} ${-s.y})`} className="cursor-grab"
      onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const svg = e.currentTarget.ownerSVGElement!, p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
        move(s.id, Math.max(-3.7, Math.min(3.7, p.x)), Math.max(-3.7, Math.min(3.7, -p.y)));
      }}>
      <circle r={0.3} fill="#0f766e" opacity={s.muted ? 0.3 : 1} />
      <text y={0.55} textAnchor="middle" fontSize={0.24} fill="#dcecea">{mix[s.id].role} ({s.tags[0]})</text>
    </g>)}
  </svg>;
}
