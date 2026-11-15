import React from "react";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useVideoConfig } from "remotion";
import "../fonts";
import { Ant, Bokeh, Cam, Drop, Grass, Ground, H0, Hero, Look, V, World } from "./Macro";

/** Thumbnail: tiny Asnost next to a huge drop, a horse-sized ant behind, grass like trees. */
const LOOK: Look = { skyTop: "#5fb2ff", skyMid: "#c8f08a", skyBottom: "#7cc23a", fog: "#b9e07c", fogDensity: 0.004, sun: 1.25, hemi: 1.15 };
// layout in screen terms: camera looks from +x+z toward the clearing; RIGHT is screen-right, BACK is away from camera
const L = V(H0.x, 0, H0.z);
const DIR = V(-1, 0, -1).normalize();
const RIGHT = V(1, 0, -1).normalize();
const at = (right: number, back: number, y = 0) => L.clone().addScaledVector(RIGHT, right).addScaledVector(DIR, back).setY(y);
const DROP_R = 2.3;
const T = 1.3;

const YELLOW = "#FFD60A";
const STROKE: React.CSSProperties = {
  fontFamily: "Montserrat",
  fontWeight: 900,
  textTransform: "uppercase",
  WebkitTextStroke: "0.09em #000",
  paintOrder: "stroke fill",
  textShadow: "0 0.05em 0 #000, 0 0 0.25em rgba(0,0,0,0.7)",
  lineHeight: 1.0,
};

export const AntCover: React.FC = () => {
  const { width, height } = useVideoConfig();
  const wide = width > height;
  const HERO = wide ? at(-0.2, 0) : at(-0.4, -0.8);
  const DROP = wide ? at(3.3, 0.3, DROP_R * 0.86) : at(2.6, 0.4, DROP_R * 0.86);
  const ANT = wide ? at(-3.6, 2.4) : at(-2.6, 4.2);
  const look = at(wide ? 0.0 : 0.0, 1, wide ? 2.4 : 2.7);
  const dist = wide ? 13 : 12.5;
  const cam: Cam = { pos: look.clone().addScaledVector(DIR, -dist).setY(wide ? 1.9 : 1.5), look, fov: wide ? 34 : 50 };
  const focus = cam.pos.distanceTo(HERO);
  const antPos = ANT;
  const antYaw = Math.atan2(cam.pos.x - antPos.x, cam.pos.z - antPos.z) + 0.35; // head-on: eyes, jaws and antennae read even as a tiny thumbnail

  const content = (
    <>
      <Ground />
      <Grass t={T} wind={1} />
      <Bokeh k={1.4} center={H0} />
      <group position={HERO} rotation={[0, Math.atan2(cam.pos.x - HERO.x, cam.pos.z - HERO.z) + 0.7, 0]}>
        <Hero t={T} pose={{ lookUp: 0.35, push: 0.35, crouch: 0.1 }} />
      </group>
      <Drop pos={DROP} r={DROP_R} t={0.2} wobble={0} body={0.35} tint="#5fd0ff" />
      <group position={antPos} rotation={[0, antYaw, 0]}>
        <Ant walk={0.3} t={T} headTurn={0.35} />
      </group>
    </>
  );
  const layers = [
    { near: focus * 2.8, far: 40000, blur: (wide ? 7 : 10), bg: true },
    { near: focus * 1.3, far: focus * 4, blur: 2.5, bg: false },
    { near: 0.04, far: focus * 1.7, blur: 0, bg: false },
  ];
  const s = wide ? width / 1280 : width / 1080; // px scale for text

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <AbsoluteFill style={{ filter: "saturate(1.45) contrast(1.15) brightness(1.05)" }}>
        {layers.map((L, i) => (
          <AbsoluteFill key={i} style={{ filter: L.blur > 0 ? `blur(${L.blur}px)` : undefined }}>
            <ThreeCanvas width={width} height={height} shadows gl={{ antialias: true, alpha: true, toneMappingExposure: 1.3 }}>
              <World cam={cam} near={L.near} far={L.far} background={L.bg} look={LOOK} shadowAt={V(H0.x - 1, 0, H0.z - 2)} shadowBox={14}>
                {content}
              </World>
            </ThreeCanvas>
          </AbsoluteFill>
        ))}
      </AbsoluteFill>
      {/* darken top and bottom so text pops */}
      <AbsoluteFill style={{ background: "linear-gradient(rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 72%, rgba(0,0,0,0.6) 100%)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)" }} />

      {/* title */}
      <div
        style={{
          position: "absolute",
          left: wide ? 40 * s : 70 * s,
          right: wide ? 40 * s : 70 * s,
          top: wide ? 26 * s : 150 * s,
          textAlign: "center",
          color: "#fff",
          fontSize: (wide ? 104 : 150) * s,
          ...STROKE,
        }}
      >
        {wide ? (
          <>
            3 мм… <span style={{ color: YELLOW }}>выживешь?</span>
          </>
        ) : (
          <>
            3 мм…
            <br />
            <span style={{ color: YELLOW, fontSize: "0.82em" }}>выживешь?</span>
          </>
        )}
      </div>

      {/* survival meter */}
      <div style={{ position: "absolute", left: (wide ? 300 : 80) * s, right: (wide ? 300 : 80) * s, bottom: (wide ? 28 : 170) * s }}>
        <div style={{ ...STROKE, WebkitTextStroke: "0.07em #000", color: "#fff", fontSize: (wide ? 44 : 66) * s, textAlign: "center", marginBottom: 12 * s }}>
          Шанс выжить: <span style={{ color: "#ff2a2a" }}>3%</span>
        </div>
        <div style={{ height: (wide ? 30 : 46) * s, borderRadius: 999, background: "rgba(0,0,0,0.75)", border: `${5 * s}px solid #fff`, overflow: "hidden", boxShadow: `0 0 ${30 * s}px rgba(255,30,30,0.9)` }}>
          <div style={{ width: "6%", height: "100%", background: "#ff2a2a", borderRadius: 999 }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
