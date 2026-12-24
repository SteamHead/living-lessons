/*
  The sample class on the public site. Invented, and labelled as a sample
  wherever it appears. It is here and not in classes/ because classes/ is the
  record of real classes. Its lessons carry no dates because none happened.
*/
import type { Records } from '../lib/records';

export const DEMO_CLASS = {
	id: 'demo-g4',
	name: 'Sample Makers',
	school: 'Sample class',
	city: '',
	year: '',
	grade: '4',
	blurb: 'A made-up class to try things out on. Teach a lesson, award a badge, watch the chart change. Only this browser sees it.',
};

const lesson = (n: number, hexId: string, badges: [string, number][]) =>
	({ id: `sample-${n}`, classId: DEMO_CLASS.id, hexId, badges: badges.map(([id, level]) => ({ id, level })) });

export const DEMO_RECORDS: Records = {
	version: 1,
	lessons: [
		lesson(1, 'hex-paper-tower', [['card-craft', 1], ['setup-and-cleanup', 1]]),
		lesson(2, 'hex-paper-tower-2', [['card-craft', 1], ['sketching', 1]]),
		lesson(3, 'hex-hot-glue-license', [['learning-station', 2], ['setup-and-cleanup', 2]]),
		lesson(4, 'hex-paper-headwear', [['card-craft', 2], ['sketching', 1]]),
		lesson(5, 'hex-cardboard-cutter-license', [['learning-station', 2], ['setup-and-cleanup', 2]]),
		lesson(6, 'hex-client-box', [['card-craft', 4], ['user-stories', 1]]),
	],
	plans: { [DEMO_CLASS.id]: ['hex-simple-circuits', 'hex-copper-tape-circuit'] },
	sessions: {},
};
