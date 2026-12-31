import { useEffect, useState, type ReactNode } from "react";
import PreviewBackground from "./PreviewBackground";
import ResumePreviewToolbar from "./ResumePreviewToolbar";

export default function ResumePreviewContainer({ children }: { children: ReactNode }) {
  const [zoom, setZoom] = useState(90);
  const zoomIn = () => setZoom(z => Math.min(z + 5, 200));
  const zoomOut = () => setZoom(z => Math.max(z - 5, 40));
  const fit = () => setZoom(window.innerWidth > 1800 ? 100 : window.innerWidth > 1500 ? 90 : window.innerWidth > 1200 ? 75 : 60);
  useEffect(() => {
    const handler = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(z => Math.max(40, Math.min(200, z + (e.deltaY < 0 ? 5 : -5))));
    };
    window.addEventListener("wheel", handler, { passive: false });
    return () => window.removeEventListener("wheel", handler);
  }, []);
  return <>
    <ResumePreviewToolbar zoom={zoom} zoomIn={zoomIn} zoomOut={zoomOut} fit={fit} setZoom={setZoom} />
    <PreviewBackground>
      <div className="flex justify-center items-start px-10 py-10">
        <div style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top center", transition: "transform .25s ease" }} className="relative">{children}</div>
      </div>
    </PreviewBackground>
  </>;
}
