import { openDB } from '../lib/db.mjs'; import { Importer } from '../lib/importer.mjs';
const db = openDB(process.argv[2]); const t = Date.now(); console.log(await new Importer(db).scan(undefined, process.argv[3]), (Date.now() - t) / 1000 + 's');
const q = (s) => console.table(db.prepare(s).all());
q(`SELECT area, count(*) n, sum(hidden) hidden, sum(msgs) msgs FROM conv GROUP BY 1`);
q(`SELECT area, project, count(*) n FROM conv WHERE hidden=0 GROUP BY 1,2 ORDER BY 1,3 DESC`);
q(`SELECT provider, count(*) calls, sum(input) input, sum(cached) cached, sum(cwrite) cwrite, sum(output) output, min(day) a, max(day) b FROM usage GROUP BY 1`);
q(`SELECT provider, model, count(*) n FROM usage GROUP BY 1,2 ORDER BY 3 DESC`);
q(`SELECT path, err FROM files WHERE err IS NOT NULL`);
