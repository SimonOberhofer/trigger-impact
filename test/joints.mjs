// node test/joints.mjs [map id ...]   finds careless joints: grooves and steps of millimetres in a floor, two materials without a border, strips that end in the open, two posts in one corner, boards that run the wrong way. What is on purpose has `meant: 'why'` at the piece
import { jointsOf } from './_joints.mjs';
import { mapIds } from './_pieces.mjs';
const NAME = {
  groove: 'groove in a floor',
  step: 'floor with a step of millimetres',
  border: 'two materials without a border',
  end: 'strip that ends in the open',
  posts: 'two posts for one',
  boards: 'boards across'
};
let bad = 0;
for (const id of process.argv.length > 2 ? process.argv.slice(2) : await mapIds()) {
  const { found } = await jointsOf(id);
  bad += found.length;
  for (const { kind, at, text } of found) console.log(`FAIL ${id} at ${at.join()}: ${NAME[kind]}, ${text}`);
  if (!found.length) console.log(`ok   ${id}`);
}
process.exit(bad ? 1 : 0);
