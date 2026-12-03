// Sunset GP — the screenshot scenes behind ?shot=start|play|overtake|finish.
// Each one plays the real rules forward from a fresh grid for a fixed time,
// the player's car steered by the same AI driver as the rivals, so the frame
// is what a real race looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { Race, SCREEN_MENU, SCREEN_RACE, SCREEN_RESULTS } from './race.js';
import { driveAI } from './car.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 30;
const OVERTAKE_SECONDS = 58;
const FINISH_LIMIT_SECONDS = 600;

/** Drive the player's car the way the AI would, at the given pace. */
function autopilot(race, pace) {
  return driveAI(race.player, race.circuit, STEP, 0.96, pace, race.rng);
}

/** Run the race forward `seconds` of race time (countdown included). */
function simulate(race, seconds, pace) {
  race.startRace();
  const total = seconds / STEP;
  for (let i = 0; i < total; i += 1) {
    race.step(STEP, autopilot(race, pace), null);
    if (race.screen === SCREEN_RESULTS) break;
  }
}

/**
 * Set up the named scene and return the race to draw. `seed` fixes the AI
 * and the scenery; any other name is the title screen.
 */
export function stageShot(name, trackIndex = 0, carIndex = 0, seed = 1) {
  const race = new Race(trackIndex, carIndex, seed);
  if (name === 'play') {
    simulate(race, PLAY_SECONDS, 1.0);
    return { race, screen: SCREEN_RACE };
  }
  if (name === 'overtake') {
    simulate(race, OVERTAKE_SECONDS, 1.06);
    return { race, screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    simulate(race, FINISH_LIMIT_SECONDS, 1.07);
    return { race, screen: SCREEN_RESULTS };
  }
  // Title screen, idling on the grid.
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    // Let the menu's world settle; nothing races yet.
  }
  return { race, screen: SCREEN_MENU };
}
