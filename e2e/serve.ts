import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

// Serves the production build with the headers Vercel will send.
const root = resolve('build');
const config: { headers: { source: string; headers: { key: string; value: string }[] }[] } = JSON.parse(
	await readFile('vercel.json', 'utf8'),
);
const headersFor = (pathname: string) =>
	Object.fromEntries(
		config.headers
			.filter(({ source }) => new RegExp(`^${source}$`).test(pathname))
			.flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
	);
const types: Record<string, string> = {
	'.html': 'text/html',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.txt': 'text/plain',
	'.xml': 'application/xml',
	'.json': 'application/json',
};

createServer(async (request, response) => {
	const { pathname } = new URL(request.url ?? '/', 'http://localhost');
	const headers = headersFor(pathname);
	const file = join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
	try {
		if (!file.startsWith(root + sep)) throw new Error('Outside the build folder');
		const body = await readFile(file);
		response.writeHead(200, { ...headers, 'content-type': types[extname(file)] ?? 'application/octet-stream' });
		response.end(body);
	} catch {
		response.writeHead(404, headers).end();
	}
}).listen(4173, '127.0.0.1');
