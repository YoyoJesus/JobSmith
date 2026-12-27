import { expect, it } from 'vitest';
import { toCsv } from './csv';
import type { Job } from './job';

const job = (over: Partial<Job>): Job => ({
	id: 'a',
	company: 'Acme',
	role: 'Intern',
	link: '',
	stage: 'saved',
	deadline: '',
	followUp: '',
	appliedOn: '',
	notes: '',
	description: '',
	updatedAt: '',
	...over,
});

it('escapes quotes, commas, line breaks and formulas', () => {
	const csv = toCsv([job({ company: 'Café, Inc', role: '=HYPERLINK("x")', notes: 'a\nb', description: 'long text' })]);
	expect(csv.startsWith('\uFEFFCompany,Role,Link,Stage,Deadline,Follow up,Applied,Notes\r\n')).toBe(true);
	expect(csv).toContain('"Café, Inc","\'=HYPERLINK(""x"")",,Saved,,,,"a\nb"\r\n');
	expect(csv).not.toContain('long text');
});

it.each(['=1', '+1', '-1', '@x', '\tx', '\rx'])('guards %j', (notes) => {
	expect(toCsv([job({ notes })])).toContain(`'${notes}`);
});
