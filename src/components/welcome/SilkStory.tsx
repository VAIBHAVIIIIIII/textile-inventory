"use client";

import { useEffect, useRef } from "react";
import "./silk3d.css";
import { MARKUP } from "./silk-markup";
import { startSilk } from "./silk-engine";

/** The welcome page: a scroll story around one strip of 3D black silk. The markup is static; the engine moves it. */
export default function SilkStory() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? startSilk(ref.current) : undefined), []);
  return <div ref={ref} className="silk3d" dangerouslySetInnerHTML={{ __html: MARKUP }} />;
}
