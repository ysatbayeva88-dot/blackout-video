import { Composition } from "remotion";
import { PlaneSim, SIM_DURATION_FRAMES } from "./sim/PlaneSim";
import { SimTest } from "./sim/SimTest";
import { BlizzardVideo } from "./blizzard/BlizzardVideo";
import { DURATION_FRAMES as BLIZZARD_FRAMES } from "./blizzard/timeline";
import { AntVideo } from "./ant/AntVideo";
import { AntCover } from "./ant/Cover";
import { DURATION_FRAMES as ANT_FRAMES } from "./ant/timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="Plane" component={PlaneSim} width={1080} height={1920} fps={30} durationInFrames={SIM_DURATION_FRAMES} />
      <Composition id="Blizzard" component={BlizzardVideo} width={1080} height={1920} fps={30} durationInFrames={BLIZZARD_FRAMES} />
      <Composition id="Ant" component={AntVideo} width={1080} height={1920} fps={30} durationInFrames={ANT_FRAMES} />
      <Composition id="AntCover" component={AntCover} width={1080} height={1920} fps={30} durationInFrames={1} />
      <Composition id="AntCoverWide" component={AntCover} width={1280} height={720} fps={30} durationInFrames={1} />
      <Composition id="SimTest" component={SimTest} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={{ mode: "final" as const }} />
    </>
  );
};
