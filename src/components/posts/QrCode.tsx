import QRCode from "qrcode";

/** Настоящий QR-код, нарисованный одним контуром SVG. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  let path = "";
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
    }
  }
  // Белое поле в четыре клетки обязательно: без него камера может не узнать код.
  return (
    <svg viewBox={`-4 -4 ${modules.size + 8} ${modules.size + 8}`} role="img" aria-label={label} shapeRendering="crispEdges" className="w-full max-w-72 bg-white">
      <path d={path} fill="#000" />
    </svg>
  );
}
